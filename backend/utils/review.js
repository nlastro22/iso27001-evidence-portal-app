import db from "../db/database.js";

export function nextReviewDate(lastReviewedAt, requirementIds) {
  if (!requirementIds?.length) return null;

  const placeholders = requirementIds.map(() => "?").join(", ");
  const row = db
    .prepare(
      `SELECT date(COALESCE(?, date('now')), '+' || MIN(cp.days) || ' days') AS next
       FROM requirements r
       JOIN cadence_policies cp ON cp.id = r.cadence_policy_id
       WHERE r.id IN (${placeholders})`,
    )
    .get(lastReviewedAt || null, ...requirementIds);

  return row?.next ?? null;
}
