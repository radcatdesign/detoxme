// GET  /api/board?doc=explainer           the newest saved version of a board (the explainer shot list)
// GET  /api/board?doc=explainer&history=1 the newest saved versions, newest first
// GET  /api/board?doc=explainer&v=<rev>   one saved version
// POST /api/board                         { action: "check", key }                     is this edit key right?
//                                         { action: "save", doc, key, data, base, force } save a new version
//
// Every save is a new file in the project's Vercel Blob store, so nothing is ever overwritten and any
// earlier version can be brought back from the page's History panel:
//   boards/<doc>/v-<inverted time>-s<shots>-w<words>.json
// The inverted time makes the newest version sort first, so the newest is one list call.
// Only someone with the edit key can save. The key itself is never stored: the page sends it, and this
// checks its SHA-256 against KEY_SHA256 below (or BOARD_EDIT_KEY_SHA256 if that is set in Vercel).

const crypto = require("crypto");

const ACCESS = process.env.COMMENTS_BLOB_ACCESS === "public" ? "public" : "private";
const KEY_SHA256 = process.env.BOARD_EDIT_KEY_SHA256 || "32db3fa3e53e83b609c7adf7f98a45ef442aed621e823f14fc307c6bad58abab";
const DOCS = new Set(["explainer"]);
const REV = /^boards\/[a-z]+\/v-\d{16}-s\d{1,4}-w\d{1,6}[\w.-]*\.json$/;
const MAX_BYTES = 400 * 1024;

const hits = new Map();
function limited(ip, max) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > max;
}
function parse(body) {
  if (body && typeof body === "object") return body;
  try { return JSON.parse(body); } catch (e) { return null; }
}
function keyOk(key) {
  if (typeof key !== "string" || !key || key.length > 200) return false;
  const a = Buffer.from(crypto.createHash("sha256").update(key).digest("hex"));
  const b = Buffer.from(KEY_SHA256);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function prefix(doc) { return "boards/" + doc + "/"; }
function counts(data) {
  let shots = 0, words = 0;
  for (const s of data.sections || []) for (const sh of s.shots || []) {
    shots++;
    words += String(sh.vo || "").split(/\s+/).filter(Boolean).length;
  }
  return { shots: Math.min(shots, 9999), words: Math.min(words, 999999) };
}
function valid(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.sections) || data.sections.length > 60) return false;
  return data.sections.every((s) => s && typeof s === "object" && Array.isArray(s.shots) && s.shots.length <= 200);
}
async function readJson(blob, item) {
  try {
    if (ACCESS === "public") {
      const r = await fetch(item.url);
      return r.ok ? await r.json() : null;
    }
    const got = await blob.get(item.pathname, { access: "private" });
    if (!got || !got.stream) return null;
    return JSON.parse(await new Response(got.stream).text());
  } catch (e) {
    return null;
  }
}
function info(item) {
  const m = /v-(\d{16})-s(\d+)-w(\d+)/.exec(item.pathname) || [];
  return { rev: item.pathname, at: 8640000000000000 - Number(m[1] || 0), shots: Number(m[2] || 0), words: Number(m[3] || 0) };
}
async function newest(blob, doc, limit) {
  const page = await blob.list({ prefix: prefix(doc) + "v-", limit });
  return page.blobs.filter((b) => REV.test(b.pathname));
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(req.method === "GET" ? 200 : 503).json({ mode: "off" });
  const blob = require("@vercel/blob");

  if (req.method === "GET") {
    const doc = String((req.query && req.query.doc) || "");
    if (!DOCS.has(doc)) return res.status(400).json({ error: "bad_doc" });
    try {
      if (req.query.history) {
        const items = await newest(blob, doc, 60);
        return res.json({ mode: "on", versions: items.map(info) });
      }
      let item;
      if (req.query.v) {
        const v = String(req.query.v);
        if (!REV.test(v) || !v.startsWith(prefix(doc))) return res.status(400).json({ error: "bad_rev" });
        item = { pathname: v, url: "" };
        if (ACCESS === "public") item = (await blob.list({ prefix: v.replace(/\.json$/, ""), limit: 1 })).blobs[0];
      } else {
        item = (await newest(blob, doc, 1))[0];
      }
      if (!item) return res.json({ mode: "on", rev: null, data: null });
      const data = await readJson(blob, item);
      if (!data) return res.status(502).json({ mode: "on", error: "storage_error" });
      return res.json({ mode: "on", ...info(item), data });
    } catch (e) {
      console.error("board read failed", e && e.message);
      return res.status(502).json({ mode: "on", error: "storage_error" });
    }
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const body = parse(req.body) || {};
  if (limited(ip, body.action === "check" ? 20 : 400)) return res.status(429).json({ error: "rate_limited" });
  if (!keyOk(body.key)) return res.status(403).json({ error: "bad_key" });
  if (body.action === "check") return res.json({ ok: true });
  if (body.action !== "save") return res.status(400).json({ error: "bad_action" });

  const doc = String(body.doc || "");
  if (!DOCS.has(doc)) return res.status(400).json({ error: "bad_doc" });
  if (!valid(body.data)) return res.status(400).json({ error: "bad_data" });
  const text = JSON.stringify(body.data);
  if (Buffer.byteLength(text) > MAX_BYTES) return res.status(413).json({ error: "too_big" });

  try {
    const head = (await newest(blob, doc, 1))[0];
    const current = head ? head.pathname : null;
    if (!body.force && (body.base || null) !== current) {
      return res.status(409).json({ error: "conflict", rev: current, at: head ? info(head).at : null });
    }
    const now = Date.now();
    const c = counts(body.data);
    const inv = String(8640000000000000 - now).padStart(16, "0");
    const put = await blob.put(prefix(doc) + "v-" + inv + "-s" + c.shots + "-w" + c.words + ".json", text, {
      access: ACCESS, contentType: "application/json", addRandomSuffix: true,
    });
    return res.json({ ok: true, rev: put.pathname, at: now, shots: c.shots, words: c.words });
  } catch (e) {
    console.error("board save failed", e && e.message);
    return res.status(502).json({ error: "storage_error" });
  }
};
