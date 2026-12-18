// Shared by api/rewrite.js and the local prompt test.
const FIELDS = {
  vo: { label: "voiceover line", guide: "Spoken by a warm female voice actor over the picture. It must sound natural read aloud, flow on from the line before and lead into the line after. Keep it close to the current length so it still fits the shot's timing: aim for the target word range given. Use plain spoken English, contractions are fine." },
  onscreen: { label: "on-screen text", guide: "Text that animates on screen. Short, complete sentences, big and readable at a glance. A short uppercase kicker followed by a period may start it (for example: THE GOOD NEWS.) if the current text uses one. It should echo the voiceover, not repeat it word for word." },
  name: { label: "shot name", guide: "An internal label for the shot on the shot list. Two to four words, plain, describes the beat." },
  shot: { label: "shot description", guide: "Direction for the animator: what we see and how it moves, in one or two plain sentences. Concrete and visual. Mention transitions only if useful." },
  note: { label: "production note", guide: "A short note for the team about this shot: why it's there, what it sets up or what to watch for. One sentence." },
  secname: { label: "section name", guide: "The name of a story section on the shot list. Two to six words that say what this part of the story does." },
  title: { label: "page title", guide: "The title of the shot list page. Two to five words." },
  eyebrow: { label: "page label", guide: "A small label above the page title. Two to four words." },
  summary: { label: "page summary", guide: "One or two sentences under the title that tell a reviewer what the page shows and how to read it." },
  footer: { label: "footer note", guide: "One or two sentences at the bottom of the page about the status of the frames and copy." },
  status: { label: "status tag", guide: "A short status tag, two to five words." },
};

const SYSTEM = `You help RADCAT, a design studio, write the copy for an 80-second animated explainer film for Detox Me, a research app from Silent Spring Institute, a nonprofit that studies environmental chemicals and health. The film tells one story: every home tells a story; cancer and chronic disease rates are rising and part of the reason is the chemicals in our air and everyday products; the good news is you can lower your exposure; most apps only scan one product at a time, which is only part of the story; the new Detox Me (an app, a wristband and reports) reads actual ingredients, looks at your whole routine and covers 100+ chemicals; how it works in three steps; it all comes together in the app; join the Detox Me Exposure Project, a research study by Silent Spring Institute.

You are asked for alternatives to one piece of copy on the film's shot list. Write options a creative director would want to choose from: each one a genuinely different take, not small word swaps of each other.

Voice: human, direct, warm and confident. Plain words. No buzzwords, no marketing filler, no hype, no clichés, no exclamation marks. Never use em dashes or en dashes. Write complete sentences unless the field is a label.

Rules that cannot bend (the copy goes through IRB review):
- No promises of health outcomes (never say it will make you healthier, reduce your risk, protect your family, take control of your health and so on).
- No fear tactics or alarming language.
- Never name other apps, companies or brands, except Detox Me, Silent Spring Institute and Clearia.
- Do not add new facts, numbers, statistics or health claims, and do not make an existing claim stronger. Keep "cancer rates" general, not a specific cancer. Keep figures exactly as they appear in the current text or the script.
- Keep product facts as given: a wristband worn for 7 days, a report in about 3 months, 100+ chemicals.

Reply with JSON only, in this exact shape: {"options": ["...", "..."]}`;

function clip(v, n) { return String(v == null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n); }
function words(s) { return String(s || "").split(/\s+/).filter(Boolean).length; }

function buildPrompt(b) {
  const f = FIELDS[b.field] || FIELDS.shot;
  const c = b.context || {};
  const n = Math.min(6, Math.max(2, Number(b.count) || 4));
  const lines = [];
  lines.push(`Write ${n} alternatives for this ${f.label}.`);
  lines.push(`What this field is: ${f.guide}`);
  const cur = clip(b.text, 1200);
  lines.push(cur ? `Current text: "${cur}"` : "The field is empty, so write first drafts for it.");
  if (b.field === "vo") {
    const w = words(cur), dur = Number(c.dur) || 0;
    const lo = Math.max(2, Math.round(w * 0.8)), hi = Math.max(lo + 1, Math.round(w * 1.2));
    lines.push(w ? `Target length: ${lo} to ${hi} words (the current line is ${w} words${dur ? ` over a ${dur}-second shot` : ""}).` : (dur ? `Target length: about ${Math.max(3, Math.round(dur * 2.6))} words for a ${dur}-second shot.` : ""));
  }
  const dir = clip(b.direction, 300);
  if (dir) lines.push(`Direction from the creative director: ${dir}`);
  if (c.shot) {
    const s = c.shot;
    lines.push("", `This is shot ${clip(s.num, 8)} "${clip(s.name, 80)}" in the section "${clip(c.section, 80)}", ${Number(s.dur) || ""} seconds.`);
    if (b.field !== "vo" && s.vo) lines.push(`Its voiceover: "${clip(s.vo, 400)}"`);
    if (b.field !== "onscreen" && s.onscreen) lines.push(`Its on-screen text: "${clip(s.onscreen, 400)}"`);
    if (b.field !== "shot" && s.shot) lines.push(`What we see: "${clip(s.shot, 400)}"`);
  }
  if (c.prev) lines.push(`Voiceover just before: "${clip(c.prev, 300)}"`);
  if (c.next) lines.push(`Voiceover just after: "${clip(c.next, 300)}"`);
  if (c.sectionShots) lines.push(`Shots in this section: ${clip(c.sectionShots, 600)}`);
  if (c.script) lines.push("", "The full voiceover script, in order:", clip(c.script, 4000));
  const avoid = (Array.isArray(b.avoid) ? b.avoid : []).slice(0, 12).map((a) => clip(a, 300)).filter(Boolean);
  if (avoid.length) lines.push("", "Already suggested, so write different ones:", ...avoid.map((a) => `- ${a}`));
  return { system: SYSTEM, user: lines.filter((l) => l !== "").join("\n"), count: n };
}

function parseOptions(text, n) {
  let out = [];
  const m = String(text || "").match(/\{[\s\S]*\}/);
  if (m) { try { const j = JSON.parse(m[0]); if (Array.isArray(j.options)) out = j.options; } catch (e) {} }
  if (!out.length) out = String(text || "").split(/\n+/).map((l) => l.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s*/, "").replace(/^"|"$/g, "").trim()).filter(Boolean);
  return out.map((o) => String(o).replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, n);
}

module.exports = { FIELDS, SYSTEM, buildPrompt, parseOptions };
