import { Router } from "express";
import multer from "multer";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, unlinkSync } from "node:fs";
import { extname, resolve } from "node:path";
import db from "../db/database.js";

const router = Router();

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

const storage = multer.diskStorage({
  destination: "uploads",
  filename: (req, file, cb) => {
    const extension = extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  defParamCharset: "utf8",
});

function sha256OfFile(path) {
  const content = readFileSync(path);
  return createHash("sha256").update(content).digest("hex");
}


const EVIDENCE_TYPES = ["document", "screenshot", "config", "link", "attestation"];
const FILE_TYPES = ["document", "screenshot"];

const DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
];

function isValidUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function validateEvidence(body, file) {
  if (!EVIDENCE_TYPES.includes(body.type)) return "Nepoznat tip dokaza.";
  if (!body.title?.trim()) return "Naslov je obavezan.";
  if (file && !FILE_TYPES.includes(body.type)) return "Ovaj tip dokaza ne prima datoteku.";

  switch (body.type) {
    case "document":
      if (!file) return "Za dokument je potrebna datoteka.";
      if (!DOCUMENT_MIME_TYPES.includes(file.mimetype))
        return "Dokument mora biti PDF, Word, Excel ili TXT.";
      break;
    case "screenshot":
      if (!file) return "Za screenshot je potrebna slika.";
      if (!file.mimetype.startsWith("image/")) return "Screenshot mora biti slika.";
      break;
    case "config":
      if (!body.configText?.trim()) return "Upišite tekst konfiguracije.";
      break;
    case "link":
      if (!isValidUrl(body.url)) return "Upišite ispravan URL (http:// ili https://).";
      break;
    case "attestation":
      if (!body.owner?.trim()) return "Vlasnik je obavezan.";
      if (!body.nextReviewAt) return "Datum sljedećeg pregleda je obavezan.";
      break;
  }

  return null;
}

function parseRequirementIds(value) {
  if (!value) return [];
  try {
    const ids = JSON.parse(value);
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

function removeUploadedFile(file) {
  if (file) unlinkSync(file.path);
}


function toEvidenceResponse(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sha256: row.sha256,
    url: row.url,
    configText: row.config_text,
    owner: row.owner,
    collectedAt: row.collected_at,
    lastReviewedAt: row.last_reviewed_at,
    nextReviewAt: row.next_review_at,
    createdBy: row.created_by_name ?? null,
    createdAt: row.created_at,
    requirementIds: row.requirement_ids ? row.requirement_ids.split(",") : [],
  };
}


const insertEvidence = db.prepare(`
  INSERT INTO evidence (
    type, title, description, file_path, file_name, mime_type, sha256,
    url, config_text, owner, last_reviewed_at, next_review_at, created_by
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertEvidenceRequirement = db.prepare(`
  INSERT INTO evidence_requirements (evidence_id, requirement_id) VALUES (?, ?)
`);


router.get("/", (req, res) => {
  const { type, requirementId, search } = req.query;
  const conditions = [];
  const params = [];
  if (type) {
    conditions.push("e.type = ?");
    params.push(type);
  }
  if (requirementId) {
    conditions.push(
      "e.id IN (SELECT evidence_id FROM evidence_requirements WHERE requirement_id = ?)",
    );
    params.push(requirementId);
  }
  if (search) {
    conditions.push("(e.title LIKE ? OR e.description LIKE ? OR e.file_name LIKE ?)");
    const term = `%${search}%`;
    params.push(term, term, term);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT e.*,
              u.name AS created_by_name,
              GROUP_CONCAT(er.requirement_id) AS requirement_ids
       FROM evidence e
       LEFT JOIN users u ON u.id = e.created_by
       LEFT JOIN evidence_requirements er ON er.evidence_id = e.id
       ${where}
       GROUP BY e.id
       ORDER BY e.created_at DESC, e.id DESC`,
    )
    .all(...params);

  res.json(rows.map(toEvidenceResponse));
});




router.get("/:id/file", (req, res) => {
  const evidence = db
    .prepare("SELECT file_path, file_name FROM evidence WHERE id = ?")
    .get(req.params.id);

  if (!evidence) {
    return res.status(404).json({ message: "Dokaz ne postoji." });
  }
  if (!evidence.file_path) {
    return res.status(400).json({ message: "Ovaj dokaz nema datoteku." });
  }
  const fullPath = resolve("uploads", evidence.file_path);
  res.download(fullPath, evidence.file_name, (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ message: "Datoteka nije pronađena na disku." });
    }
  });
});



router.post("/", upload.single("file"), (req, res) => {
  const body = req.body;
  const file = req.file;

  const error = validateEvidence(body, file);
  if (error) {
    removeUploadedFile(file);
    return res.status(400).json({ message: error });
  }

  const hasFile = FILE_TYPES.includes(body.type);
  const sha256 = hasFile ? sha256OfFile(file.path) : null;
  const requirementIds = parseRequirementIds(body.requirementIds);
  const userId = Number(req.get("X-User-Id")) || null;

  db.exec("BEGIN");
  try {
    const result = insertEvidence.run(
      body.type,
      body.title.trim(),
      body.description?.trim() || null,
      hasFile ? file.filename : null,
      hasFile ? file.originalname : null,
      hasFile ? file.mimetype : null,
      sha256,
      body.type === "link" ? body.url.trim() : null,
      body.type === "config" ? body.configText : null,
      body.owner?.trim() || null,
      body.lastReviewedAt || null,
      body.nextReviewAt || null,
      userId,
    );

    const evidenceId = Number(result.lastInsertRowid);

    for (const requirementId of requirementIds) {
      insertEvidenceRequirement.run(evidenceId, requirementId);
    }

    db.exec("COMMIT");
    res.status(201).json({ id: evidenceId, sha256 });
  } catch (err) {
    db.exec("ROLLBACK");
    removeUploadedFile(file);
    res.status(400).json({ message: `Dokaz nije spremljen: ${err.message}` });
  }
});

export default router;