// GET /scans (or /api/scans): how many times each printed QR code has been scanned.
// Open it in a browser for a table, or add ?format=json for the numbers.
// Counts come from the file names api/scan.js writes, so nothing here reads visitor data.

const { PIECES } = require("./scan.js");
const NAME = /^scans\/([a-z0-9][a-z0-9-]{0,23})\/(\d{4}-\d{2}-\d{2})\/([a-z0-9]+)-[a-z0-9]+\.json$/;

async function tally(blob) {
  const byCode = {};
  let cursor, seen = 0, capped = false;
  do {
    const page = await blob.list({ prefix: "scans/", limit: 1000, cursor });
    for (const f of page.blobs) {
      const m = NAME.exec(f.pathname);
      if (!m) continue;
      const [, code, date, t36] = m;
      const at = parseInt(t36, 36);
      const c = byCode[code] || (byCode[code] = { code, label: (PIECES[code] || {}).label || code, total: 0, days: {}, first: at, last: at });
      c.total += 1;
      c.days[date] = (c.days[date] || 0) + 1;
      if (at < c.first) c.first = at;
      if (at > c.last) c.last = at;
    }
    seen += page.blobs.length;
    cursor = page.hasMore ? page.cursor : undefined;
    if (seen >= 100000) { capped = true; break; }
  } while (cursor);

  // Codes starting with "test" are for checking the setup and stay out of the total.
  const pieces = Object.values(byCode).sort((a, b) => a.code.localeCompare(b.code));
  const real = pieces.filter((p) => !p.code.startsWith("test"));
  for (const code of Object.keys(PIECES)) {
    if (!byCode[code]) real.push({ code, label: PIECES[code].label, total: 0, days: {}, first: null, last: null });
  }
  real.sort((a, b) => a.code.localeCompare(b.code));
  return {
    total: real.reduce((n, p) => n + p.total, 0),
    pieces: real,
    tests: pieces.filter((p) => p.code.startsWith("test")).reduce((n, p) => n + p.total, 0),
    capped,
  };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const when = (t) => t ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(new Date(t)) : "none yet";

function page(data) {
  const days = [...new Set(data.pieces.flatMap((p) => Object.keys(p.days)))].sort().reverse().slice(0, 60);
  const head = data.pieces.map((p) => `<th>${esc(p.label)}</th>`).join("");
  const rows = days.map((d) => `<tr><td>${d}</td>${data.pieces.map((p) => `<td>${p.days[d] || ""}</td>`).join("")}</tr>`).join("");
  const cards = data.pieces.map((p) => `<div class="card"><p class="k">${esc(p.label)}</p><p class="n">${p.total}</p><p class="s">Code <code>${esc(p.code)}</code> · last scan ${esc(when(p.last))}</p></div>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Detox Me QR scans</title>
<style>body{font:16px/1.5 "Nunito Sans",system-ui,sans-serif;color:#0e2b5c;margin:0;background:#f5f6fa}main{max-width:880px;margin:0 auto;padding:48px 24px}h1{font-size:32px;margin:0 0 4px}p{margin:0}.lead{color:#45526b;margin-bottom:28px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-bottom:32px}.card{background:#fff;border:1px solid #d5dbe8;border-radius:14px;padding:20px}.k{font-weight:700;color:#2962ff;font-size:13px;letter-spacing:.06em;text-transform:uppercase}.n{font-size:48px;font-weight:600;line-height:1.1}.s{color:#45526b;font-size:14px}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d5dbe8;border-radius:14px;overflow:hidden}th,td{text-align:left;padding:10px 16px;border-bottom:1px solid #e9edf6;font-variant-numeric:tabular-nums}th{font-size:13px;color:#45526b}tr:last-child td{border-bottom:0}.note{color:#45526b;font-size:14px;margin-top:20px}</style></head>
<body><main><h1>QR scans</h1><p class="lead">${data.total} scan${data.total === 1 ? "" : "s"} of the printed QR codes so far. Days are in Eastern time.</p>
<div class="cards">${cards}</div>
${days.length ? `<table><thead><tr><th>Day</th>${head}</tr></thead><tbody>${rows}</tbody></table>` : `<p class="note">No scans yet.</p>`}
<p class="note">A scan is counted each time someone opens the address in a QR code. No IP address, location or cookie is kept.${data.tests ? ` ${data.tests} setup test${data.tests === 1 ? "" : "s"} left out.` : ""}${data.capped ? " Showing the first 100,000 scans." : ""}</p></main></body></html>`;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: "storage_not_connected" });
  try {
    const data = await tally(require("@vercel/blob"));
    const wantsJson = (req.query && req.query.format === "json") || !/text\/html/.test(String(req.headers.accept || ""));
    if (wantsJson) return res.json(data);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(page(data));
  } catch (e) {
    console.error("scans tally failed", e && e.message);
    return res.status(502).json({ error: "storage_error" });
  }
};
