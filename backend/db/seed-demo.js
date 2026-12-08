// Upisuje demo dokaze (15 dokaza za 16 Annex A kontrola) i njihove datoteke u uploads/.
// Pokreće se s: npm run seed:demo   (nakon npm run seed)
// Može se pokrenuti više puta: stari demo dokazi se brišu i upisuju ponovno.

import { createHash } from "node:crypto";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import db from "./database.js";
import { demoEvidence } from "./seed-data/demo-evidence.js";
import { makePdf, makePng } from "../utils/demo-files.js";
import { nextReviewDate } from "../utils/review.js";

const UPLOADS = "uploads";
const DAY = 24 * 60 * 60 * 1000;

const MIME_TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  txt: "text/plain",
};

function dateFromToday(days) {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

function buildFile(file, title) {
  switch (file.kind) {
    case "pdf":
      return makePdf(title, file.lines);
    case "png":
      return makePng(640, 360, file.rects);
    case "txt":
      return Buffer.from(file.text, "utf8");
    default:
      throw new Error(`Nepoznata vrsta demo datoteke: ${file.kind}`);
  }
}

const requirementCount = db
  .prepare("SELECT COUNT(*) AS n FROM requirements")
  .get().n;
if (requirementCount === 0) {
  console.error("Katalog je prazan. Prvo pokrenite: npm run seed");
  process.exit(1);
}

const findUser = db.prepare("SELECT id FROM users WHERE email = ?");
const findByTitle = db.prepare(
  "SELECT id, file_path FROM evidence WHERE title = ?",
);
const deleteEvidence = db.prepare("DELETE FROM evidence WHERE id = ?");
const requirementExists = db.prepare("SELECT 1 FROM requirements WHERE id = ?");

const insertEvidence = db.prepare(`
  INSERT INTO evidence (
    type, title, description, file_path, file_name, mime_type, sha256,
    url, config_text, owner, collected_at, last_reviewed_at, next_review_at, created_by
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertLink = db.prepare(`
  INSERT INTO evidence_requirements (evidence_id, requirement_id) VALUES (?, ?)
`);

mkdirSync(UPLOADS, { recursive: true });

const linkedRequirements = new Set();
const writtenFiles = [];
const oldFiles = [];

db.exec("BEGIN");
try {
  for (const item of demoEvidence) {
    // Ukloni prethodnu verziju istog demo dokaza.
    for (const old of findByTitle.all(item.title)) {
      deleteEvidence.run(old.id);
      if (old.file_path) oldFiles.push(old.file_path);
    }

    let filePath = null;
    let fileName = null;
    let mimeType = null;
    let sha256 = null;

    if (item.file) {
      const content = buildFile(item.file, item.title);
      fileName = item.file.name;
      filePath = `demo-${fileName}`;
      mimeType = MIME_TYPES[item.file.kind];
      sha256 = createHash("sha256").update(content).digest("hex");
      writeFileSync(resolve(UPLOADS, filePath), content);
      writtenFiles.push(filePath);
    }

    const result = insertEvidence.run(
      item.type,
      item.title,
      item.description ?? null,
      filePath,
      fileName,
      mimeType,
      sha256,
      item.url ?? null,
      item.configText ?? null,
      item.owner ?? null,
      dateFromToday(-item.collectedDaysAgo),
      dateFromToday(-item.lastReviewedDaysAgo),
      nextReviewDate(
        dateFromToday(-item.lastReviewedDaysAgo),
        item.requirementIds,
      ),
      findUser.get(item.createdBy)?.id ?? null,
    );

    const evidenceId = Number(result.lastInsertRowid);
    for (const requirementId of item.requirementIds) {
      if (!requirementExists.get(requirementId)) {
        throw new Error(`Zahtjev ${requirementId} ne postoji u katalogu.`);
      }
      insertLink.run(evidenceId, requirementId);
      linkedRequirements.add(requirementId);
    }
  }

  db.exec("COMMIT");

  // Stare datoteke brišemo tek nakon uspješnog upisa (osim onih koje smo upravo prepisali).
  for (const file of oldFiles.filter((f) => !writtenFiles.includes(f))) {
    try {
      unlinkSync(resolve(UPLOADS, file));
    } catch {
      // datoteka možda više ne postoji
    }
  }

  const controls = [...linkedRequirements].filter((id) =>
    id.startsWith("A."),
  ).length;
  console.log(
    `Upisano: ${demoEvidence.length} demo dokaza, povezano s ${controls} kontrola ` +
      `i ${linkedRequirements.size - controls} klauzula; ${writtenFiles.length} datoteka u uploads/.`,
  );
} catch (error) {
  db.exec("ROLLBACK");
  console.error(
    "Greška pri upisu demo podataka, ništa nije spremljeno:",
    error.message,
  );
  process.exit(1);
}
