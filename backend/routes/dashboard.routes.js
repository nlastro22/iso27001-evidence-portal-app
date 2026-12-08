import { Router } from "express";
import db from "../db/database.js";

const router = Router();

const DAY = 24 * 60 * 60 * 1000;
const MAX_AMBER_DAYS = 30;

const toDay = (value) => Math.floor(new Date(value).getTime() / DAY);
const fromDay = (day) => new Date(day * DAY).toISOString().slice(0, 10);

const amberWindow = (cadenceDays) =>
  Math.min(MAX_AMBER_DAYS, Math.round(cadenceDays * 0.25));

function expiryDay(evidence, cadenceDays) {
  if (evidence.next_review_at) return toDay(evidence.next_review_at);
  const base = evidence.last_reviewed_at ?? evidence.collected_at;
  return base ? toDay(base) + cadenceDays : null;
}


function computeStatus(evidenceList, cadenceDays, today) {
  const expiries = evidenceList
    .map((e) => expiryDay(e, cadenceDays))
    .filter((d) => d !== null);

  if (expiries.length === 0) {
    return { status: "red", reason: "missing", expiresAt: null, daysLeft: null };
  }

  const latest = Math.max(...expiries);
  const daysLeft = latest - today;
  const base = { expiresAt: fromDay(latest), daysLeft };

  if (daysLeft < 0) return { status: "red", reason: "expired", ...base };
  if (daysLeft <= amberWindow(cadenceDays)) {
    return { status: "amber", reason: "expiring", ...base };
  }
  return { status: "green", reason: "valid", ...base };
}

router.get("/", (req, res) => {
  const today = toDay(new Date().toISOString().slice(0, 10));

  const requirements = db
    .prepare(
      `SELECT r.id, r.type, r.theme, r.title, r.parent_id AS parentId,
              c.name AS cadenceName, c.days AS cadenceDays
       FROM requirements r
       JOIN cadence_policies c ON c.id = r.cadence_policy_id
       ORDER BY r.sort_order`,
    )
    .all();

  const evidenceRows = db
    .prepare(
      `SELECT er.requirement_id AS requirementId, e.id, e.collected_at,
              e.last_reviewed_at, e.next_review_at
       FROM evidence_requirements er
       JOIN evidence e ON e.id = er.evidence_id`,
    )
    .all();

  const evidenceByRequirement = new Map();
  for (const row of evidenceRows) {
    if (!evidenceByRequirement.has(row.requirementId)) {
      evidenceByRequirement.set(row.requirementId, []);
    }
    evidenceByRequirement.get(row.requirementId).push(row);
  }

  const suggestionRows = db
    .prepare("SELECT requirement_id AS requirementId, text FROM suggestions ORDER BY id")
    .all();
  const suggestionsByRequirement = new Map();
  for (const row of suggestionRows) {
    if (!suggestionsByRequirement.has(row.requirementId)) {
      suggestionsByRequirement.set(row.requirementId, []);
    }
    suggestionsByRequirement.get(row.requirementId).push(row.text);
  }

  const controls = requirements.map((r) => {
    const list = evidenceByRequirement.get(r.id) ?? [];
    return {
      id: r.id,
      type: r.type,
      theme: r.theme,
      title: r.title,
      parentId: r.parentId,
      cadenceName: r.cadenceName,
      cadenceDays: r.cadenceDays,
      evidenceCount: list.length,
      suggestions: suggestionsByRequirement.get(r.id) ?? [],
      ...computeStatus(list, r.cadenceDays, today),
    };
  });

  const count = (status) => controls.filter((c) => c.status === status).length;
  const total = controls.length;
  const green = count("green");
  const amber = count("amber");
  const red = count("red");

  res.json({
    generatedAt: new Date().toISOString(),
    summary: {
      total,
      green,
      amber,
      red,
      coveragePercent: total ? Math.round(((green + amber) / total) * 100) : 0,
    },
    controls,
  });
});

export default router;