// POST /api/checkout: starts a Stripe Checkout for My Environment Report, for yourself or as a gift.
// GET  /api/checkout: tells the page whether checkout is on, and in test or live mode.
//
// Vercel settings: STRIPE_SECRET_KEY (sk_test_... until launch). Optional: STRIPE_PRICE_ID to use a
// price made in the Stripe dashboard instead of the built-in $449.

const { PRICE_CENTS, PRODUCT, PRODUCT_DESC, stripe, enrollCode } = require("./_lib/stripe");

const EMAIL = /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]{2,}$/;
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 15;
}
function clean(v, max) {
  return String(v || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}
function parse(body) {
  if (body && typeof body === "object") return body;
  try { return JSON.parse(body); } catch (e) { return null; }
}

module.exports = async function handler(req, res) {
  const key = process.env.STRIPE_SECRET_KEY || "";
  const mode = !key ? "off" : key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test";

  if (req.method === "GET") return res.json({ mode, price: PRICE_CENTS / 100 });
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (mode === "off") return res.status(503).json({ error: "not_configured" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (limited(ip)) return res.status(429).json({ error: "rate_limited" });

  const body = parse(req.body) || {};
  const gift = body.type === "gift";
  const code = enrollCode();
  const meta = { type: gift ? "gift" : "self", enroll_code: code };

  if (gift) {
    const g = body.gift || {};
    meta.recipient_name = clean(g.recipientName, 80);
    meta.recipient_email = clean(g.recipientEmail, 200).toLowerCase();
    meta.sender_name = clean(g.senderName, 80);
    meta.message = clean(g.message, 400);
    if (!meta.recipient_name || !meta.sender_name) return res.status(400).json({ error: "missing_name" });
    if (!EMAIL.test(meta.recipient_email)) return res.status(400).json({ error: "bad_email" });
  }

  // Back to the page the visitor came from (the landing page, wherever it is hosted).
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const base = "https://" + host + "/landing/";

  const line = process.env.STRIPE_PRICE_ID
    ? { price: process.env.STRIPE_PRICE_ID, quantity: 1 }
    : {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: PRICE_CENTS,
          product_data: { name: gift ? PRODUCT + " (gift)" : PRODUCT, description: PRODUCT_DESC },
        },
      };

  try {
    const session = await stripe("checkout/sessions", {
      mode: "payment",
      line_items: [line],
      success_url: base + "?checkout=success&type=" + meta.type,
      cancel_url: base + "#options",
      billing_address_collection: "auto",
      submit_type: gift ? "pay" : "auto",
      metadata: meta,
      payment_intent_data: { description: gift ? "Detox Me Exposure Project kit (gift)" : "Detox Me Exposure Project kit", metadata: meta },
      custom_text: {
        submit: {
          message: gift
            ? "Right after you pay, we email " + meta.recipient_name + " your message and their enrollment code."
            : "Right after you pay, we email you an enrollment code to join the study in the Detox Me app.",
        },
      },
    });
    return res.json({ url: session.url, mode });
  } catch (e) {
    return res.status(502).json({ error: "stripe_error" });
  }
};
