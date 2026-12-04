// POST /api/stripe-webhook: Stripe calls this when a checkout is paid. It emails the enrollment code,
// and for a gift it emails the recipient the buyer's message, through Resend.
//
// Vercel settings: STRIPE_WEBHOOK_SECRET (from the webhook endpoint in Stripe, event
// checkout.session.completed), RESEND_API_KEY, EMAIL_FROM (a sender on a domain verified in Resend,
// e.g. "Detox Me <hello@yourdomain.org>"). Optional: ENROLL_URL, the page a gift link opens
// (defaults to this site's /landing/ page, which greets gift recipients).

const { verifySignature } = require("./_lib/stripe");

function esc(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// The signature covers the exact bytes Stripe sent, so read the body before anything parses it.
async function readRaw(req) {
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === "string" ? Buffer.from(c) : c);
  if (chunks.length) return Buffer.concat(chunks).toString("utf8");
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString("utf8");
  if (typeof req.body === "string") return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
  return "";
}

async function send(idempotencyKey, msg) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(Object.assign({ from: process.env.EMAIL_FROM }, msg)),
  });
  if (!r.ok) throw new Error("resend " + r.status);
}

function shell(title, inner) {
  return '<!doctype html><html><body style="margin:0;background:#eef1f6;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0b1a36">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff">' +
    '<tr><td style="background:#0e2b5c;color:#ffffff;padding:22px 28px;font-size:15px;font-weight:700;letter-spacing:.02em">Detox Me <span style="font-weight:400;opacity:.7">by Silent Spring Institute</span></td></tr>' +
    '<tr><td style="padding:32px 28px 12px;font-size:24px;line-height:1.25;font-weight:600">' + esc(title) + "</td></tr>" +
    '<tr><td style="padding:0 28px 32px;font-size:16px;line-height:1.55;color:#33405a">' + inner + "</td></tr>" +
    "</table></td></tr></table></body></html>";
}

function codeBlock(code) {
  return '<p style="margin:24px 0 8px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#5d6a84">Enrollment code</p>' +
    '<p style="margin:0 0 24px;font-size:26px;font-weight:700;letter-spacing:.06em;color:#2962ff">' + esc(code) + "</p>";
}

function button(href, label) {
  return '<p style="margin:8px 0 24px"><a href="' + esc(href) + '" style="display:inline-block;background:#2962ff;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:100px">' + esc(label) + "</a></p>";
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }
  const raw = await readRaw(req);
  if (!verifySignature(raw, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET)) {
    return res.status(400).json({ error: "bad_signature" });
  }
  let event;
  try { event = JSON.parse(raw); } catch (e) { return res.status(400).json({ error: "bad_json" }); }
  if (event.type !== "checkout.session.completed") return res.json({ received: true });

  const s = event.data.object;
  if (s.payment_status !== "paid") return res.json({ received: true });
  const m = s.metadata || {};
  const buyer = (s.customer_details && s.customer_details.email) || s.customer_email;
  const buyerName = (s.customer_details && s.customer_details.name) || "";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const enrollBase = process.env.ENROLL_URL || "https://" + host + "/landing/";
  const link = enrollBase + (enrollBase.includes("?") ? "&" : "?") + "gift=" + encodeURIComponent(m.enroll_code || "");

  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return res.status(500).json({ error: "email_not_configured" });

  try {
    if (m.type === "gift") {
      const note = m.message
        ? '<blockquote style="margin:20px 0;padding:16px 20px;background:#eaefff;border-left:3px solid #2962ff;font-size:17px;color:#0b1a36">' +
          esc(m.message).replace(/\n/g, "<br>") + '<br><span style="display:block;margin-top:10px;font-size:14px;color:#5d6a84">From ' + esc(m.sender_name) + "</span></blockquote>"
        : "";
      await send("gift-" + s.id, {
        to: [m.recipient_email],
        reply_to: buyer || undefined,
        subject: m.sender_name + " sent you a Detox Me wristband kit",
        html: shell("Hi " + m.recipient_name + ", you've been given a Detox Me wristband kit", note +
          "<p>" + esc(m.sender_name) + " gave you a place in the Detox Me Exposure Project, a research study by Silent Spring Institute. " +
          "You'll wear a chemical-sensing wristband for 7 days and get a report on 100+ chemicals in the air around you, plus steps to lower your exposures.</p>" +
          codeBlock(m.enroll_code) +
          "<p>Join the study in the new Detox Me app, enter this code, and tell us where to ship your kit. It's already paid for.</p>" +
          button(link, "Claim your kit")),
        text: (m.message ? m.message + "\n\nFrom " + m.sender_name + "\n\n" : "") +
          m.sender_name + " gave you a place in the Detox Me Exposure Project by Silent Spring Institute.\n\n" +
          "Your enrollment code: " + m.enroll_code + "\n\nJoin the study in the Detox Me app, enter the code, and tell us where to ship your kit. It's already paid for.\n" + link,
      });
      if (buyer) {
        await send("gift-receipt-" + s.id, {
          to: [buyer],
          subject: "Your gift is on its way to " + m.recipient_name,
          html: shell("Your gift is on its way", "<p>We emailed " + esc(m.recipient_name) + " (" + esc(m.recipient_email) + ") your message and their enrollment code. " +
            "They'll join the study in the Detox Me app and tell us where to ship the kit.</p>" + codeBlock(m.enroll_code) +
            "<p>Keep this code in case they need it again.</p>"),
          text: "We emailed " + m.recipient_name + " (" + m.recipient_email + ") your message and their enrollment code: " + m.enroll_code,
        });
      }
    } else if (buyer) {
      await send("self-" + s.id, {
        to: [buyer],
        subject: "You're in: your Detox Me enrollment code",
        html: shell((buyerName ? "Thanks, " + buyerName.split(" ")[0] + ". " : "Thanks. ") + "You're in.",
          "<p>Your wristband kit, lab analysis and My Environment Report are paid for, along with 2 months of My Personal Care Report.</p>" +
          codeBlock(m.enroll_code) +
          "<p>Join the study in the new Detox Me app, enter this code, and tell us where to ship your kit.</p>" + button(link, "Get started")),
        text: "Your Detox Me enrollment code: " + m.enroll_code + "\nJoin the study in the Detox Me app, enter the code, and tell us where to ship your kit.\n" + link,
      });
    }
  } catch (e) {
    return res.status(500).json({ error: "email_failed" }); // Stripe retries; the idempotency keys stop duplicates
  }
  return res.json({ received: true });
};
