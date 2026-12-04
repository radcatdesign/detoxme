// Shared helpers for checkout and the Stripe webhook. Underscored folders are not deployed as functions.

const crypto = require("crypto");

const PRICE_CENTS = 44900; // My Environment Report, per SSI's FAQ
const PRODUCT = "My Environment Report";
const PRODUCT_DESC = "Detox Me Exposure Project: wristband kit, prepaid return shipping, lab analysis and your report, plus 2 months of My Personal Care Report.";

// Stripe's API takes form-encoded bodies with bracketed keys.
function form(obj, prefix, out) {
  out = out || [];
  Object.keys(obj).forEach((k) => {
    const v = obj[k];
    if (v === undefined || v === null || v === "") return;
    const key = prefix ? prefix + "[" + k + "]" : k;
    if (typeof v === "object") form(v, key, out);
    else out.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(v)));
  });
  return out.join("&");
}

async function stripe(path, params) {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.STRIPE_SECRET_KEY,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form(params),
  });
  const data = await r.json();
  if (!r.ok) {
    const err = new Error((data.error && data.error.message) || "stripe_error");
    err.status = r.status;
    throw err;
  }
  return data;
}

// Short code a participant enters in the app to claim a paid kit: DM-XXXX-XXXX, no look-alike letters.
function enrollCode() {
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(8);
  let s = "";
  for (let i = 0; i < 8; i++) s += A[bytes[i] % A.length];
  return "DM-" + s.slice(0, 4) + "-" + s.slice(4);
}

function verifySignature(raw, header, secret, toleranceSec) {
  if (!header || !secret) return false;
  const parts = {};
  header.split(",").forEach((p) => {
    const i = p.indexOf("=");
    const k = p.slice(0, i), v = p.slice(i + 1);
    (parts[k] = parts[k] || []).push(v);
  });
  const t = parts.t && parts.t[0];
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > (toleranceSec || 300)) return false;
  const expected = crypto.createHmac("sha256", secret).update(t + "." + raw, "utf8").digest("hex");
  return (parts.v1 || []).some((sig) => {
    const a = Buffer.from(sig, "hex"), b = Buffer.from(expected, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

module.exports = { PRICE_CENTS, PRODUCT, PRODUCT_DESC, stripe, enrollCode, verifySignature };
