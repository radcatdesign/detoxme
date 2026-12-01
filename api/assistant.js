// Detox Me assistant: Vercel serverless function behind POST /api/assistant.
//
// Set ANTHROPIC_API_KEY in the Vercel project settings to turn it on. Until then it
// answers 503 and the page falls back to its built-in FAQ answers, so nothing breaks.
// Answers come only from src/assistant-kb.json, the same file the page uses.

const KB = require("../src/assistant-kb.json");

const MODEL = process.env.ASSISTANT_MODEL || "claude-haiku-5-5";
const EMERGENCY = new RegExp(KB.guard.emergency, "i");
const MEDICAL = new RegExp(KB.guard.medical, "i");
const SYSTEM = KB.rules + "\n\nINFORMATION:\n" + KB.entries.map((e) => "- " + e.title + " " + e.answer).join("\n");

// Light per-instance rate limit: 20 questions per visitor per 10 minutes.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = 20;
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_HITS;
}

function parse(body) {
  if (body && typeof body === "object") return body;
  try { return JSON.parse(body); } catch (e) { return null; }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "not_configured" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (limited(ip)) return res.status(429).json({ error: "rate_limited" });

  const body = parse(req.body);
  const turns = (Array.isArray(body && body.messages) ? body.messages : [])
    .slice(-7)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
  while (turns.length && turns[0].role !== "user") turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== "user") return res.status(400).json({ error: "bad_request" });

  // Health questions never reach the model.
  const question = turns[turns.length - 1].content;
  if (EMERGENCY.test(question)) return res.json({ text: KB.guard.emergencyText });
  if (MEDICAL.test(question)) return res.json({ text: KB.guard.medicalText.replace(/:$/, ".") });

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 400, system: SYSTEM, messages: turns }),
    });
    if (!r.ok) return res.status(502).json({ error: "upstream" });
    const data = await r.json();
    const text = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    if (!text) return res.status(502).json({ error: "empty" });
    return res.json({ text });
  } catch (e) {
    return res.status(502).json({ error: "upstream" });
  }
};
