// Upisuje katalog (klauzule, kontrole i rokove), uloge i demo korisnike u bazu.
// Pokreće se s: npm run seed
// Može se pokrenuti više puta: postojeći zapisi se ažuriraju, ništa se ne duplicira.

import db from "./database.js";
import { clauses } from "./seed-data/clauses.js";
import { controls } from "./seed-data/controls.js";
import {
  cadences,
  cadenceByRequirement,
  DEFAULT_CADENCE,
} from "./seed-data/cadences.js";
import { roles } from "./seed-data/roles.js";
import { users } from "./seed-data/users.js";
import { hashPassword } from "../utils/password.js";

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

const insertRole = db.prepare(`
  INSERT INTO roles (id, name) VALUES (?, ?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name
`);

const insertUser = db.prepare(`
  INSERT INTO users (name, email, password_hash, role_id) VALUES (?, ?, ?, ?)
  ON CONFLICT(email) DO UPDATE SET
    name = excluded.name,
    password_hash = excluded.password_hash,
    role_id = excluded.role_id
`);

const cadenceFor = (id) => cadenceByRequirement[id] ?? DEFAULT_CADENCE;

db.exec("BEGIN");
try {
  for (const c of cadences) {
    insertCadence.run(c.id, c.name, c.days);
  }

  let order = 0;

  for (const [id, title, summary, parentId] of clauses) {
    const cadence = parentId ? cadenceFor(id) : null;
    insertRequirement.run(
      id,
      "clause",
      null,
      title,
      summary,
      parentId,
      cadence,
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

  for (const r of roles) {
    insertRole.run(r.id, r.name);
  }

  for (const u of users) {
    insertUser.run(u.name, u.email, hashPassword(u.password), u.roleId);
  }

  db.exec("COMMIT");
  console.log(
    `Upisano: ${clauses.length} klauzula, ${controls.length} kontrola, ${cadences.length} rokova, ` +
      `${roles.length} uloge, ${users.length} korisnika.`,
  );
} catch (error) {
  db.exec("ROLLBACK");
  console.error("Greška pri upisu, ništa nije spremljeno:", error.message);
  process.exit(1);
}
