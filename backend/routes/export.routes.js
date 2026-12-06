import { Router } from "express";
import { ZipArchive } from "archiver";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import db from "../db/database.js";

const router = Router();

const MAX_REQUIREMENTS = 200;
const EXPIRING_DAYS = 30;

const THEME_LABELS = {
  organizational: "Organizacijske kontrole",
  people: "Kontrole vezane uz ljude",
  physical: "Fizičke kontrole",
  technological: "Tehnološke kontrole",
};

const TYPE_LABELS = {
  document: "Dokument",
  screenshot: "Snimka zaslona",
  config: "Konfiguracija",
  link: "Poveznica",
  attestation: "Izjava",
};

const STATUS_LABELS = {
  valid: "Valjan",
  expiring: "Uskoro ističe",
  expired: "Istekao",
  "no-date": "Bez roka",
  covered: "Pokriveno",
  "no-evidence": "Nema dokaza",
};

// ---------- pomoćne funkcije ----------

const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");

const today = () => new Date().toISOString().slice(0, 10);

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function evidenceStatus(nextReviewAt, now) {
  if (!nextReviewAt) return "no-date";
  if (nextReviewAt < now) return "expired";
  if (nextReviewAt <= addDays(now, EXPIRING_DAYS)) return "expiring";
  return "valid";
}

function requirementStatus(statuses) {
  if (statuses.length === 0) return "no-evidence";
  if (statuses.some((s) => s !== "expired")) return "covered";
  return "expired";
}

// Ime datoteke bez dijakritika i posebnih znakova, da radi na svim sustavima.
function safeFileName(name) {
  return (
    name
      .replace(/đ/g, "dj")
      .replace(/Đ/g, "Dj")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\w.-]+/g, "_")
      .replace(/_+/g, "_")
      .slice(0, 100) || "datoteka"
  );
}

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function formatDate(isoDate) {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}.${m}.${y}.`;
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function timestampForName(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `_${pad(date.getHours())}${pad(date.getMinutes())}`
  );
}

// ---------- GET /api/export/requirements ----------
// Popis klauzula i kontrola s brojem dokaza, za odabir na stranici "Export za reviziju".

router.get("/requirements", (req, res) => {
  const now = today();
  const soon = addDays(now, EXPIRING_DAYS);

  const rows = db
    .prepare(
      `SELECT r.id, r.type, r.theme, r.title,
              COUNT(e.id) AS evidenceCount,
              SUM(CASE WHEN e.next_review_at < ? THEN 1 ELSE 0 END) AS expiredCount,
              SUM(CASE WHEN e.next_review_at >= ? AND e.next_review_at <= ? THEN 1 ELSE 0 END) AS expiringCount
       FROM requirements r
       LEFT JOIN evidence_requirements er ON er.requirement_id = r.id
       LEFT JOIN evidence e ON e.id = er.evidence_id
       GROUP BY r.id
       ORDER BY r.sort_order`,
    )
    .all(now, now, soon);

  res.json(
    rows.map((r) => ({
      id: r.id,
      type: r.type,
      theme: r.theme,
      title: r.title,
      evidenceCount: r.evidenceCount,
      expiredCount: r.expiredCount ?? 0,
      expiringCount: r.expiringCount ?? 0,
    })),
  );
});

// ---------- POST /api/export ----------
// Tijelo: { "requirementIds": ["A.5.1", "A.8.13", ...] }
// Odgovor: ZIP s datotekama dokaza, manifest.json (SHA-256), index.html i SHA256SUMS.txt.

function loadExportData(requirementIds) {
  const placeholders = requirementIds.map(() => "?").join(", ");

  const requirements = db
    .prepare(
      `SELECT id, type, theme, title, summary
       FROM requirements
       WHERE id IN (${placeholders})
       ORDER BY sort_order`,
    )
    .all(...requirementIds);

  const evidenceRows = db
    .prepare(
      `SELECT e.*, u.name AS created_by_name, er.requirement_id
       FROM evidence_requirements er
       JOIN evidence e ON e.id = er.evidence_id
       LEFT JOIN users u ON u.id = e.created_by
       WHERE er.requirement_id IN (${placeholders})
       ORDER BY e.id`,
    )
    .all(...requirementIds);

  return { requirements, evidenceRows };
}

function buildExport(requirementIds, generatedBy) {
  const now = today();
  const { requirements, evidenceRows } = loadExportData(requirementIds);

  const found = new Set(requirements.map((r) => r.id));
  const unknown = requirementIds.filter((id) => !found.has(id));
  if (unknown.length) {
    const error = new Error(`Nepoznati zahtjevi: ${unknown.join(", ")}`);
    error.status = 400;
    throw error;
  }

  // Jedan dokaz može pokrivati više kontrola, ali u ZIP ide samo jednom.
  const evidenceById = new Map();
  for (const row of evidenceRows) {
    if (!evidenceById.has(row.id)) evidenceById.set(row.id, { row, requirementIds: [] });
    evidenceById.get(row.id).requirementIds.push(row.requirement_id);
  }

  const files = []; // { path, content, sha256, size }
  const evidence = [];

  for (const { row, requirementIds: linked } of evidenceById.values()) {
    let file = null;

    if (row.file_path) {
      const zipPath = `dokazi/E${row.id}-${safeFileName(row.file_name ?? row.file_path)}`;
      let content = null;
      try {
        content = readFileSync(resolve("uploads", row.file_path));
      } catch {
        // datoteka nedostaje na disku – zabilježimo u manifestu
      }

      if (content) {
        const hash = sha256(content);
        files.push({ path: zipPath, content, sha256: hash, size: content.length });
        file = {
          path: zipPath,
          originalName: row.file_name,
          mimeType: row.mime_type,
          size: content.length,
          sha256: hash,
          storedSha256: row.sha256,
          integrity: row.sha256 && row.sha256 !== hash ? "mismatch" : "ok",
        };
      } else {
        file = {
          path: null,
          originalName: row.file_name,
          mimeType: row.mime_type,
          size: null,
          sha256: null,
          storedSha256: row.sha256,
          integrity: "missing",
        };
      }
    } else if (row.type === "config" && row.config_text) {
      const zipPath = `dokazi/E${row.id}-konfiguracija.txt`;
      const content = Buffer.from(row.config_text, "utf8");
      const hash = sha256(content);
      files.push({ path: zipPath, content, sha256: hash, size: content.length });
      file = {
        path: zipPath,
        originalName: null,
        mimeType: "text/plain",
        size: content.length,
        sha256: hash,
        storedSha256: null,
        integrity: "ok",
      };
    }

    evidence.push({
      id: row.id,
      type: row.type,
      title: row.title,
      description: row.description,
      owner: row.owner,
      createdBy: row.created_by_name ?? null,
      collectedAt: row.collected_at,
      lastReviewedAt: row.last_reviewed_at,
      nextReviewAt: row.next_review_at,
      status: evidenceStatus(row.next_review_at, now),
      url: row.url,
      configText: row.config_text,
      requirementIds: linked,
      file,
    });
  }

  const requirementList = requirements.map((r) => {
    const linked = evidence.filter((e) => e.requirementIds.includes(r.id));
    return {
      id: r.id,
      type: r.type,
      theme: r.theme,
      title: r.title,
      summary: r.summary,
      status: requirementStatus(linked.map((e) => e.status)),
      evidenceIds: linked.map((e) => e.id),
    };
  });

  const summary = {
    requirements: requirementList.length,
    requirementsWithoutEvidence: requirementList.filter((r) => r.status === "no-evidence").length,
    evidence: evidence.length,
    expiredEvidence: evidence.filter((e) => e.status === "expired").length,
    files: files.length,
    missingFiles: evidence.filter((e) => e.file?.integrity === "missing").length,
    hashMismatches: evidence.filter((e) => e.file?.integrity === "mismatch").length,
  };

  const meta = {
    generatedAt: new Date().toISOString(),
    generatedBy,
    standard: "ISO/IEC 27001:2022",
  };

  return { meta, summary, requirements: requirementList, evidence, files };
}

// ---------- index.html za auditora ----------

function statusBadge(status) {
  return `<span class="badge ${status}">${escapeHtml(STATUS_LABELS[status])}</span>`;
}

function renderEvidence(e) {
  const rows = [
    ["Vrsta", TYPE_LABELS[e.type] ?? e.type],
    ["Vlasnik", e.owner ?? "—"],
    ["Prikupljeno", formatDate(e.collectedAt)],
    ["Zadnji pregled", formatDate(e.lastReviewedAt)],
    ["Sljedeći pregled", formatDate(e.nextReviewAt)],
  ];

  let body = "";
  if (e.file?.path) {
    body += `<p><a href="${escapeHtml(e.file.path)}">Otvori datoteku: ${escapeHtml(
      e.file.originalName ?? e.file.path.split("/").pop(),
    )}</a> <span class="muted">(${formatSize(e.file.size)})</span></p>`;
    body += `<p class="hash">SHA-256: <code>${e.file.sha256}</code>${
      e.file.integrity === "mismatch"
        ? ' <span class="badge expired">Hash ne odgovara zapisu u bazi!</span>'
        : ""
    }</p>`;
  } else if (e.file?.integrity === "missing") {
    body += `<p><span class="badge expired">Datoteka nije pronađena na poslužitelju</span></p>`;
  }
  if (e.url) {
    body += `<p>Poveznica: <a href="${escapeHtml(e.url)}" rel="noopener">${escapeHtml(e.url)}</a></p>`;
  }
  if (e.configText) {
    body += `<pre>${escapeHtml(e.configText)}</pre>`;
  }

  return `
      <article class="evidence">
        <header>
          <h4>E${e.id} · ${escapeHtml(e.title)}</h4>
          ${statusBadge(e.status)}
        </header>
        ${e.description ? `<p>${escapeHtml(e.description)}</p>` : ""}
        <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join("")}</dl>
        ${body}
      </article>`;
}

function renderIndexHtml(data) {
  const { meta, summary, requirements, evidence } = data;
  const evidenceById = new Map(evidence.map((e) => [e.id, e]));
  const generated = new Date(meta.generatedAt).toLocaleString("hr-HR", {
    timeZone: "Europe/Zagreb",
  });

  const toc = requirements
    .map(
      (r) => `
        <tr>
          <td><a href="#req-${escapeHtml(r.id)}">${escapeHtml(r.id)}</a></td>
          <td>${escapeHtml(r.title)}</td>
          <td>${r.evidenceIds.length}</td>
          <td>${statusBadge(r.status)}</td>
        </tr>`,
    )
    .join("");

  const sections = requirements
    .map((r) => {
      const group = r.type === "control" ? THEME_LABELS[r.theme] ?? "" : "Klauzula";
      const items = r.evidenceIds.map((id) => renderEvidence(evidenceById.get(id))).join("");
      return `
    <section class="requirement" id="req-${escapeHtml(r.id)}">
      <header>
        <div>
          <div class="muted">${escapeHtml(group)}</div>
          <h3>${escapeHtml(r.id)} – ${escapeHtml(r.title)}</h3>
          ${r.summary ? `<p class="muted">${escapeHtml(r.summary)}</p>` : ""}
        </div>
        ${statusBadge(r.status)}
      </header>
      ${items || '<p class="empty">Za ovaj zahtjev nije priložen nijedan dokaz.</p>'}
    </section>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="hr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Paket dokaza za reviziju – ${escapeHtml(meta.standard)}</title>
<style>
  body { font-family: system-ui, "Segoe UI", Roboto, sans-serif; margin: 0; background: #f4f6fa; color: #1c1f24; line-height: 1.45; }
  main { max-width: 1000px; margin: 0 auto; padding: 32px 24px 64px; }
  h1 { margin: 0 0 4px; font-size: 28px; }
  h2 { margin: 40px 0 12px; font-size: 20px; }
  h3 { margin: 2px 0 4px; font-size: 18px; }
  h4 { margin: 0; font-size: 15px; }
  a { color: #1f4e99; }
  .muted { color: #5c6470; font-size: 14px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-top: 24px; }
  .card { background: #fff; border: 1px solid #dde2ea; border-radius: 10px; padding: 14px 16px; }
  .card b { display: block; font-size: 26px; }
  table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #dde2ea; border-radius: 10px; overflow: hidden; }
  th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid #eef1f5; font-size: 14px; }
  th { background: #eef1f6; }
  .requirement { background: #fff; border: 1px solid #dde2ea; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
  .requirement > header, .evidence > header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .evidence { border-top: 1px solid #eef1f5; margin-top: 16px; padding-top: 16px; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 16px; margin: 8px 0; font-size: 14px; }
  dt { color: #5c6470; }
  dd { margin: 0; }
  pre { background: #1c1f24; color: #e7eaf0; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 13px; }
  code { font-size: 12px; word-break: break-all; }
  .hash { font-size: 13px; }
  .badge { display: inline-block; white-space: nowrap; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
  .valid, .covered { background: #d7f5df; color: #1b6b35; }
  .expiring { background: #ffe3c2; color: #8a4800; }
  .expired, .no-evidence { background: #fde0e0; color: #a01c1c; }
  .no-date { background: #e6e9ef; color: #444b55; }
  .empty { color: #a01c1c; }
  @media print { body { background: #fff; } .requirement { break-inside: avoid; } }
</style>
</head>
<body>
<main>
  <h1>Paket dokaza za reviziju</h1>
  <div class="muted">${escapeHtml(meta.standard)} · generirano ${escapeHtml(generated)}${
    meta.generatedBy ? ` · ${escapeHtml(meta.generatedBy.name)}` : ""
  }</div>

  <div class="cards">
    <div class="card"><b>${summary.requirements}</b>zahtjeva u paketu</div>
    <div class="card"><b>${summary.evidence}</b>dokaza</div>
    <div class="card"><b>${summary.files}</b>datoteka s hashom</div>
    <div class="card"><b>${summary.expiredEvidence}</b>isteklih dokaza</div>
    <div class="card"><b>${summary.requirementsWithoutEvidence}</b>zahtjeva bez dokaza</div>
  </div>

  <h2>Sadržaj</h2>
  <table>
    <thead><tr><th>Oznaka</th><th>Naziv</th><th>Dokaza</th><th>Status</th></tr></thead>
    <tbody>${toc}</tbody>
  </table>

  <h2>Zahtjevi i dokazi</h2>
  ${sections}

  <h2>Provjera cjelovitosti</h2>
  <div class="requirement">
    <p>Za svaku datoteku u mapi <code>dokazi/</code> izračunat je SHA-256 hash. Hashevi su zapisani u
    <code>manifest.json</code> i <code>SHA256SUMS.txt</code>. Ako se hash datoteke podudara sa zapisanim,
    datoteka nije mijenjana nakon izvoza.</p>
    <p class="muted">Windows (PowerShell): <code>Get-FileHash -Algorithm SHA256 .\\dokazi\\IME_DATOTEKE</code><br>
    Linux / macOS: <code>sha256sum -c SHA256SUMS.txt</code></p>
  </div>
</main>
</body>
</html>
`;
}

// ---------- ruta ----------

router.post("/", (req, res, next) => {
  const ids = req.body?.requirementIds;

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: "Odaberite barem jednu kontrolu za export." });
  }
  if (ids.length > MAX_REQUIREMENTS || ids.some((id) => typeof id !== "string")) {
    return res.status(400).json({ message: "Neispravan popis kontrola." });
  }

  const userId = Number(req.get("X-User-Id")) || null;
  const user = userId ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(userId) : null;

  let data;
  try {
    data = buildExport([...new Set(ids)], user ?? null);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    return next(err);
  }

  const folder = `iso27001-export_${timestampForName(new Date())}`;

  const indexHtml = Buffer.from(renderIndexHtml(data), "utf8");
  const indexEntry = {
    path: "index.html",
    content: indexHtml,
    sha256: sha256(indexHtml),
    size: indexHtml.length,
  };
  const allFiles = [...data.files, indexEntry];

  const manifest = {
    format: "iso27001-evidence-export/1",
    standard: data.meta.standard,
    generatedAt: data.meta.generatedAt,
    generatedBy: data.meta.generatedBy,
    hashAlgorithm: "SHA-256",
    summary: data.summary,
    requirements: data.requirements,
    evidence: data.evidence.map(({ configText, ...rest }) => rest),
    files: allFiles.map(({ path, sha256: hash, size }) => ({ path, sha256: hash, size })),
  };
  const manifestJson = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");

  const checksums = [...allFiles, { path: "manifest.json", sha256: sha256(manifestJson) }]
    .map((f) => `${f.sha256}  ${f.path}`)
    .join("\n");

  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="${folder}.zip"`);
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on("error", (err) => {
    console.error("Greška pri izradi ZIP-a:", err);
    res.destroy(err);
  });
  archive.pipe(res);

  for (const file of allFiles) {
    archive.append(file.content, { name: `${folder}/${file.path}` });
  }
  archive.append(manifestJson, { name: `${folder}/manifest.json` });
  archive.append(`${checksums}\n`, { name: `${folder}/SHA256SUMS.txt` });

  archive.finalize();
});

export default router;
