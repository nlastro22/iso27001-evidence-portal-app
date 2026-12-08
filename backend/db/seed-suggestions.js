import db from "./database.js";
import { suggestions } from "./seed-data/suggestions.js";

const exists = db.prepare("SELECT 1 FROM requirements WHERE id = ?");
const insert = db.prepare("INSERT INTO suggestions (requirement_id, text) VALUES (?, ?)");

let written = 0;

db.exec("BEGIN");
try {
  db.exec("DELETE FROM suggestions");
  for (const [requirementId, texts] of Object.entries(suggestions)) {
    if (!exists.get(requirementId)) {
      console.warn(`Preskačem ${requirementId}: ne postoji u katalogu.`);
      continue;
    }
    for (const text of texts) {
      insert.run(requirementId, text);
      written++;
    }
  }
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}

console.log(`Upisano: ${written} preporuka za ${Object.keys(suggestions).length} zahtjeva.`);