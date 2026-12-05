import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

const db = new DatabaseSync("database.sqlite");

db.exec("PRAGMA foreign_keys = ON;");

const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
db.exec(schema);

export default db;
