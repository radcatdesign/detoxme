// POST /api/rewrite: rewrite ideas for one piece of copy on the explainer shot list (the ✦ Rewrite button
// in edit mode). Only someone with the shot list's edit key can use it.
//   body: { key, field, text, direction, avoid: [..], count, context: { shot, section, prev, next, script, sectionShots, dur } }
//   reply: { options: ["...", ...], model }
// GET /api/rewrite: { ready, via } says whether a model is set up, without calling it.
//
// It uses the first of these that is set up:
//   1. ANTHROPIC_API_KEY in Vercel: Claude through the Anthropic API (REWRITE_MODEL, default claude-sonnet-5-5).
//   2. Vercel AI Gateway: AI_GATEWAY_API_KEY if set, otherwise the deployment's own OIDC token, so it needs
//      no key at all once the team has AI Gateway credit (REWRITE_GATEWAY_MODEL, default anthropic/claude-sonnet-5.5).
// The prompt and the copy rules (no outcome promises, no fear, no other brands, no new claims) are in
// _lib/rewrite-prompt.js.

const keyOk = require("./_lib/edit-key");
const { FIELDS, buildPrompt, parseOptions } = require("./_lib/rewrite-prompt");

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 80;
}
function parse(body) {
  if (body && typeof body === "object") return body;
  try { return JSON.parse(body); } catch (e) { return null; }
}
function route(req) {
  if (process.env.ANTHROPIC_API_KEY) return { via: "anthropic" };
  const token = process.env.AI_GATEWAY_API_KEY || req.headers["x-vercel-oidc-token"] || process.env.VERCEL_OIDC_TOKEN;
  if (token) return { via: process.env.AI_GATEWAY_API_KEY ? "gateway-key" : "gateway-oidc", token };
  return { via: null };
}

async function viaAnthropic(p) {
  const model = process.env.REWRITE_MODEL || "claude-sonnet-5-5";
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 900, temperature: 0.9, system: p.system, messages: [{ role: "user", content: p.user }] }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status, message: (data.error && data.error.message) || "" };
  return { model, text: (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("") };
}
async function viaGateway(p, token) {
  const model = process.env.REWRITE_GATEWAY_MODEL || "anthropic/claude-sonnet-5.5";
  const r = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + token },
    body: JSON.stringify({ model, max_tokens: 900, temperature: 0.9, messages: [{ role: "system", content: p.system }, { role: "user", content: p.user }] }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return { status: r.status, message: (data.error && (data.error.message || data.error)) || "" };
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  return { model, text: (msg && (typeof msg.content === "string" ? msg.content : (msg.content || []).map((c) => c.text || "").join(""))) || "" };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const how = route(req);
  if (req.method === "GET") return res.json({ ready: !!how.via, via: how.via });
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (limited(ip)) return res.status(429).json({ error: "rate_limited" });
  const body = parse(req.body) || {};
  if (!keyOk(body.key)) return res.status(403).json({ error: "bad_key" });
  if (!FIELDS[body.field]) return res.status(400).json({ error: "bad_field" });
  if (!how.via) return res.status(503).json({ error: "not_configured" });

  const p = buildPrompt(body);
  try {
    const out = how.via === "anthropic" ? await viaAnthropic(p) : await viaGateway(p, how.token);
    if (out.status) {
      console.error("rewrite upstream", how.via, out.status, String(out.message).slice(0, 300));
      const setup = out.status === 401 || out.status === 403 || /credit card|credits|billing/i.test(String(out.message));
      return res.status(502).json({ error: setup ? "setup" : "upstream", via: how.via, detail: String(out.message).slice(0, 200) });
    }
    const options = parseOptions(out.text, p.count);
    if (!options.length) return res.status(502).json({ error: "empty" });
    return res.json({ options, model: out.model });
  } catch (e) {
    console.error("rewrite failed", e && e.message);
    return res.status(502).json({ error: "upstream" });
  }
};
