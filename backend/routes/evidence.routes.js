import { Router } from "express";
import multer from "multer";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, unlinkSync } from "node:fs";
import { extname, resolve } from "node:path";
import db from "../db/database.js";
import { nextReviewDate } from "../utils/review.js";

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

const EVIDENCE_TYPES = [
  "document",
  "screenshot",
  "config",
  "link",
  "attestation",
];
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

function validateEvidence(body, file, hasExistingFile = false) {
  if (!EVIDENCE_TYPES.includes(body.type)) return "Nepoznat tip dokaza.";
  if (!body.title?.trim()) return "Naslov je obavezan.";
  if (file && !FILE_TYPES.includes(body.type))
    return "Ovaj tip dokaza ne prima datoteku.";

  switch (body.type) {
    case "document":
      if (!file && !hasExistingFile) return "Za dokument je potrebna datoteka.";
      if (file && !DOCUMENT_MIME_TYPES.includes(file.mimetype))
        return "Dokument mora biti PDF, Word, Excel ili TXT.";
      break;
    case "screenshot":
      if (!file && !hasExistingFile) return "Za screenshot je potrebna slika.";
      if (file && !file.mimetype.startsWith("image/"))
        return "Screenshot mora biti slika.";
      break;
    case "config":
      if (!body.configText?.trim()) return "Upišite tekst konfiguracije.";
      break;
    case "link":
      if (!isValidUrl(body.url))
        return "Upišite ispravan URL (http:// ili https://).";
      break;
    case "attestation":
      if (!body.owner?.trim()) return "Vlasnik je obavezan.";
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

function deleteStoredFile(fileName) {
  try {
    unlinkSync(resolve("uploads", fileName));
  } catch {}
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

const updateEvidence = db.prepare(`
  UPDATE evidence SET
    title = ?, description = ?, file_path = ?, file_name = ?, mime_type = ?, sha256 = ?,
    url = ?, config_text = ?, owner = ?, last_reviewed_at = ?, next_review_at = ?
  WHERE id = ?
`);

const deleteEvidenceRequirements = db.prepare(`
  DELETE FROM evidence_requirements WHERE evidence_id = ?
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
    conditions.push(
      "(e.title LIKE ? OR e.description LIKE ? OR e.file_name LIKE ?)",
    );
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
      body.nextReviewAt || nextReviewDate(body.lastReviewedAt, requirementIds),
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

router.put("/:id", upload.single("file"), (req, res) => {
  const file = req.file;
  const existing = db
    .prepare("SELECT * FROM evidence WHERE id = ?")
    .get(req.params.id);

  if (!existing) {
    removeUploadedFile(file);
    return res.status(404).json({ message: "Dokaz ne postoji." });
  }

  const body = { ...req.body, type: existing.type };

  const error = validateEvidence(body, file, Boolean(existing.file_path));
  if (error) {
    removeUploadedFile(file);
    return res.status(400).json({ message: error });
  }

  const requirementIds = parseRequirementIds(body.requirementIds);

  const filePath = file ? file.filename : existing.file_path;
  const fileName = file ? file.originalname : existing.file_name;
  const mimeType = file ? file.mimetype : existing.mime_type;
  const sha256 = file ? sha256OfFile(file.path) : existing.sha256;

  db.exec("BEGIN");
  try {
    updateEvidence.run(
      body.title.trim(),
      body.description?.trim() || null,
      filePath,
      fileName,
      mimeType,
      sha256,
      body.type === "link" ? body.url.trim() : null,
      body.type === "config" ? body.configText : null,
      body.owner?.trim() || null,
      body.lastReviewedAt || null,
      body.nextReviewAt ||
        nextReviewDate(
          body.lastReviewedAt || (file ? null : existing.collected_at),
          requirementIds,
        ),
      existing.id,
    );

    deleteEvidenceRequirements.run(existing.id);
    for (const requirementId of requirementIds) {
      insertEvidenceRequirement.run(existing.id, requirementId);
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    removeUploadedFile(file);
    return res
      .status(400)
      .json({ message: `Dokaz nije spremljen: ${err.message}` });
  }

  if (file && existing.file_path) {
    deleteStoredFile(existing.file_path);
  }

  res.json({ id: existing.id, sha256 });
});

router.delete("/:id", (req, res) => {
  const existing = db
    .prepare("SELECT id, file_path FROM evidence WHERE id = ?")
    .get(req.params.id);

  if (!existing) {
    return res.status(404).json({ message: "Dokaz ne postoji." });
  }

  db.prepare("DELETE FROM evidence WHERE id = ?").run(existing.id);

  if (existing.file_path) {
    deleteStoredFile(existing.file_path);
  }

  res.status(204).end();
});

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    let message = `Greška pri uploadu: ${err.message}`;
    if (err.code === "LIMIT_FILE_SIZE")
      message = "Datoteka je prevelika (najviše 20 MB).";
    if (err.code === "LIMIT_UNEXPECTED_FILE")
      message = "Datoteka mora biti poslana u polju 'file'.";
    return res.status(400).json({ message });
  }

  console.error(err);
  res.status(500).json({ message: "Greška na serveru." });
});

export default router;
