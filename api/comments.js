// GET  /api/comments: every open comment thread on the page, plus whether commenting is on.
// POST /api/comments: start a thread, reply to one, or resolve one.
//
// Comments are kept in a Vercel Blob store connected to this project (it sets BLOB_READ_WRITE_TOKEN).
// Each comment is its own small file, so two people writing at once never overwrite each other:
//   wc/<thread>/c-<time>-<id>.json   a comment (the first one in a thread also holds where it was left)
//   wc/<thread>/x-<time>.json        the thread was resolved
// Turn commenting off before a public launch with COMMENTS_OFF=1. COMMENTS_BLOB_ACCESS=public if the
// store was made public (the default here is private).

const ACCESS = process.env.COMMENTS_BLOB_ACCESS === "public" ? "public" : "private";
const PREFIX = "wc/";
const ID = /^[a-z0-9]{10,24}$/;

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 40;
}
function clean(v, max) {
  return String(v || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}
function parse(body) {
  if (body && typeof body === "object") return body;
  try { return JSON.parse(body); } catch (e) { return null; }
}
function rid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
function frac(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 1000) / 1000)) : 0.5;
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

async function allThreads(blob) {
  const files = [];
  let cursor;
  do {
    const page = await blob.list({ prefix: PREFIX, limit: 1000, cursor });
    files.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor && files.length < 5000);

  const byThread = new Map();
  for (const f of files) {
    const [, tid, name] = f.pathname.split("/");
    if (!ID.test(tid || "") || !name) continue;
    if (!byThread.has(tid)) byThread.set(tid, { id: tid, comments: [], files: [], resolved: false });
    const t = byThread.get(tid);
    if (name.startsWith("x-")) t.resolved = true;
    else if (name.startsWith("c-")) t.files.push(f);
  }

  const open = [...byThread.values()].filter((t) => !t.resolved);
  await Promise.all(open.map(async (t) => {
    const docs = await Promise.all(t.files.map((f) => readJson(blob, f)));
    for (const d of docs) {
      if (!d || typeof d.text !== "string") continue;
      t.comments.push({ id: String(d.id || ""), name: String(d.name || "Guest"), text: d.text, at: Number(d.at) || 0 });
      if (d.anchor && !t.anchor) t.anchor = d.anchor;
    }
    t.comments.sort((a, b) => a.at - b.at);
    delete t.files;
  }));
  const threads = open.filter((t) => t.comments.length && t.anchor);
  threads.sort((a, b) => a.comments[0].at - b.comments[0].at);
  return { threads, resolved: byThread.size - open.length };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const on = !!process.env.BLOB_READ_WRITE_TOKEN && process.env.COMMENTS_OFF !== "1";
  if (!on) return res.status(req.method === "GET" ? 200 : 503).json({ mode: "off" });

  const blob = require("@vercel/blob");

  if (req.method === "GET") {
    try {
      const { threads, resolved } = await allThreads(blob);
      return res.json({ mode: "on", threads, resolved });
    } catch (e) {
      console.error("comments list failed", e && e.message);
      return res.status(502).json({ mode: "on", error: "storage_error", threads: [] });
    }
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (limited(ip)) return res.status(429).json({ error: "rate_limited" });

  const body = parse(req.body) || {};
  if (clean(body.website, 200)) return res.json({ ok: true }); // honeypot: pretend it worked

  const action = body.action;
  const now = Date.now();
  const put = (path, doc) => blob.put(path, JSON.stringify(doc), {
    access: ACCESS, contentType: "application/json", addRandomSuffix: true,
  });

  try {
    if (action === "create" || action === "reply") {
      const text = clean(body.text, 1000);
      const name = clean(body.name, 60) || "Guest";
      if (!text) return res.status(400).json({ error: "empty" });
      let tid = action === "create" ? rid() : String(body.thread || "");
      if (!ID.test(tid)) return res.status(400).json({ error: "bad_thread" });
      const doc = { id: rid(), name, text, at: now };
      if (action === "create") {
        const a = body.anchor || {};
        const path = clean(a.path, 600);
        if (!path) return res.status(400).json({ error: "bad_anchor" });
        doc.anchor = { path, fx: frac(a.fx), fy: frac(a.fy), label: clean(a.label, 120), page: clean(a.page, 200) || "/" };
      }
      await put(PREFIX + tid + "/c-" + now.toString(36) + "-" + doc.id + ".json", doc);
      return res.json({ ok: true, thread: tid, comment: { id: doc.id, name, text, at: now }, anchor: doc.anchor });
    }
    if (action === "resolve") {
      const tid = String(body.thread || "");
      if (!ID.test(tid)) return res.status(400).json({ error: "bad_thread" });
      await put(PREFIX + tid + "/x-" + now.toString(36) + ".json", { at: now, name: clean(body.name, 60) || "Guest" });
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: "bad_action" });
  } catch (e) {
    console.error("comments write failed", e && e.message);
    return res.status(502).json({ error: "storage_error" });
  }
};
