// The shot list's edit key. Only its SHA-256 lives here; set BOARD_EDIT_KEY_SHA256 in Vercel to change it.
const crypto = require("crypto");

const KEY_SHA256 = process.env.BOARD_EDIT_KEY_SHA256 || "32db3fa3e53e83b609c7adf7f98a45ef442aed621e823f14fc307c6bad58abab";

module.exports = function keyOk(key) {
  if (typeof key !== "string" || !key || key.length > 200) return false;
  const a = Buffer.from(crypto.createHash("sha256").update(key).digest("hex"));
  const b = Buffer.from(KEY_SHA256);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
