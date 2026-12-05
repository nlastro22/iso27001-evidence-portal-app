import db from "./database.js";
import { clauses } from "./seed-data/clauses.js";
import { controls } from "./seed-data/controls.js";
import { cadences, cadenceByRequirement } from "./seed-data/cadences.js";

const DEFAULT_CADENCE = 1;

const insertCadence = db.prepare(`
  INSERT INTO cadence_policies (id, name, days) VALUES (?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name, days = excluded.days
`);

const insertRequirement = db.prepare(`
  INSERT INTO requirements (id, type, theme, title, summary, parent_id, cadence_policy_id, sort_order)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    type = excluded.type,
    theme = excluded.theme,
    title = excluded.title,
    summary = excluded.summary,
    parent_id = excluded.parent_id,
    cadence_policy_id = excluded.cadence_policy_id,
    sort_order = excluded.sort_order
`);

const cadenceFor = (id) => cadenceByRequirement[id] ?? DEFAULT_CADENCE;

db.exec("BEGIN");
try {
  for (const c of cadences) {
    insertCadence.run(c.id, c.name, c.days);
  }

  let order = 0;

  for (const [id, title, summary, parentId] of clauses) {
    insertRequirement.run(
      id,
      "clause",
      null,
      title,
      summary,
      parentId,
      cadenceFor(id),
      order++,
    );
  }

  for (const [id, theme, title, summary] of controls) {
    insertRequirement.run(
      id,
      "control",
      theme,
      title,
      summary,
      null,
      cadenceFor(id),
      order++,
    );
  }

  db.exec("COMMIT");
  console.log(
    `Upisano: ${clauses.length} klauzula, ${controls.length} kontrola, ${cadences.length} rokova.`,
  );
} catch (error) {
  db.exec("ROLLBACK");
  console.error("Greška pri upisu, ništa nije spremljeno:", error.message);
  process.exit(1);
}
