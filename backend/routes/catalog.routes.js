import { Router } from "express";
import db from "../db/database.js";

const router = Router();

router.get("/", (req, res) => {
  const { type, theme, search } = req.query;

  const conditions = [];
  const params = [];

  if (type) {
    conditions.push("r.type = ?");
    params.push(type);
  }
  if (theme) {
    conditions.push("r.theme = ?");
    params.push(theme);
  }
  if (search) {
    conditions.push("(r.id LIKE ? OR r.title LIKE ? OR r.summary LIKE ?)");
    const term = `%${search}%`;
    params.push(term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const requirements = db
    .prepare(
      `SELECT r.id, r.type, r.theme, r.title, r.summary, r.parent_id AS parentId,
              c.name AS cadenceName, c.days AS cadenceDays
       FROM requirements r
       LEFT JOIN cadence_policies c ON c.id = r.cadence_policy_id
       ${where}
       ORDER BY r.sort_order`,
    )
    .all(...params);

  res.json(requirements);
});

router.get("/:id", (req, res) => {
  const requirement = db
    .prepare(
      `SELECT r.id, r.type, r.theme, r.title, r.summary, r.parent_id AS parentId,
              c.name AS cadenceName, c.days AS cadenceDays
       FROM requirements r
       LEFT JOIN cadence_policies c ON c.id = r.cadence_policy_id
       WHERE r.id = ?`,
    )
    .get(req.params.id);

  if (!requirement) {
    return res
      .status(404)
      .json({ message: `Zahtjev ${req.params.id} ne postoji.` });
  }

  requirement.suggestions = db
    .prepare(
      "SELECT text FROM suggestions WHERE requirement_id = ? ORDER BY id",
    )
    .all(req.params.id)
    .map((row) => row.text);

  res.json(requirement);
});

export default router;
