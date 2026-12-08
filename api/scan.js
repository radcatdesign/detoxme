// GET /api/scan?c=<code>: count one QR scan, then send the visitor on to the page.
//
// Printed QR codes point at https://detoxmeapp.org/?c=<code>. vercel.json sends those requests
// here, this counts the scan, and the visitor lands on the page with UTM tags so the sign-up
// forms and analytics know which printed piece they came from.
//
// Each scan is one small file in the Vercel Blob store connected to this project, named so
// that counting never has to open a file:
//   scans/<code>/<yyyy-mm-dd>/<time>-<id>.json
// Nothing that identifies the visitor is kept: no IP address, no location, no cookie. Only the
// code, the time and whether the phone was iOS, Android or something else.

const ACCESS = process.env.COMMENTS_BLOB_ACCESS === "public" ? "public" : "private";
const CODE = /^[a-z0-9][a-z0-9-]{0,23}$/;

// Known printed pieces. Add a line here when a new piece gets its own QR code.
// Codes that aren't listed are still counted, under the code itself.
const PIECES = {
  "rc-a": { label: "Rack card A (app)", source: "rack_card", content: "option_a" },
  "rc-d": { label: "Rack card D (Exposure Project)", source: "rack_card", content: "option_d" },
};

// Link previewers and crawlers fetch the address without anyone scanning. Don't count them.
const NOT_A_PERSON = /facebookexternalhit|slackbot|twitterbot|whatsapp|telegrambot|discordbot|linkedinbot|pinterest|googlebot|bingbot|applebot|vercel-screenshot/i;

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 30;
}
function day(now) {
  // SSI is in Massachusetts, so days are counted in Eastern time.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(now));
}
function device(ua) {
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/android/i.test(ua)) return "android";
  return "other";
}

module.exports = async function handler(req, res) {
  const raw = String((req.query && req.query.c) || "").toLowerCase().trim();
  const code = CODE.test(raw) ? raw : "";
  const piece = PIECES[code];

  const tags = new URLSearchParams({
    utm_source: piece ? piece.source : "qr",
    utm_medium: "qr",
    utm_campaign: "soft_launch",
  });
  if (code) tags.set("utm_content", piece ? piece.content : code);
  const next = "/?" + tags.toString();

  const ua = String(req.headers["user-agent"] || "");
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const count = code && req.method === "GET" && process.env.BLOB_READ_WRITE_TOKEN
    && !NOT_A_PERSON.test(ua) && !limited(ip);

  if (count) {
    const now = Date.now();
    const path = "scans/" + code + "/" + day(now) + "/" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 8) + ".json";
    try {
      const blob = require("@vercel/blob");
      // Never keep someone waiting on storage: give it a moment, then send them on regardless.
      await Promise.race([
        blob.put(path, JSON.stringify({ code, at: new Date(now).toISOString(), device: device(ua) }), {
          access: ACCESS, contentType: "application/json", addRandomSuffix: false,
        }),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch (e) {
      console.error("scan not saved", e && e.message);
    }
  }

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Location", next);
  res.status(302).end();
};

module.exports.PIECES = PIECES;
