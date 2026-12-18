// Paystack webhook verification (pure, testable). Two schemes are accepted:
//  - new: header "Paystack-Signature: t=<unix seconds>,v1=<whk_ key id>:<hex>" = HMAC-SHA512(whsec_ secret, `${t}.${raw}`), within 300 s;
//  - legacy: header "x-paystack-signature" = HMAC-SHA512(secret key, raw), no timestamp.
import crypto from "crypto";

export const PAYSTACK_IPS = ["52.31.139.75", "52.49.173.169", "52.214.14.220"];
const eq = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const hmac = (key, text) => crypto.createHmac("sha512", key).update(text).digest("hex");

export function parseSignature(header) {
  const out = { t: null, v1: [] };
  for (const part of String(header || "").split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim(),
      v = part.slice(i + 1).trim();
    if (k === "t") out.t = Number(v);
    else if (k === "v1") {
      const c = v.lastIndexOf(":");
      out.v1.push(c >= 0 ? v.slice(c + 1) : v);
    }
  }
  return out;
}

/** Returns { ok, scheme, reason }. `now` in milliseconds. */
export function verifyPaystackWebhook({
  raw,
  signature,
  legacySignature,
  webhookSecret,
  secretKey,
  now = Date.now(),
  tolerance = 300,
}) {
  if (signature && webhookSecret) {
    const { t, v1 } = parseSignature(signature);
    if (!t || !v1.length) return { ok: false, reason: "malformed signature" };
    if (Math.abs(now / 1000 - t) > tolerance) return { ok: false, reason: "signature too old" };
    const expect = hmac(webhookSecret, `${t}.${raw}`);
    if (v1.some((s) => eq(s.toLowerCase(), expect))) return { ok: true, scheme: "v1" };
    return { ok: false, reason: "bad signature" };
  }
  if (legacySignature && secretKey) {
    return eq(String(legacySignature).toLowerCase(), hmac(secretKey, raw))
      ? { ok: true, scheme: "legacy" }
      : { ok: false, reason: "bad signature" };
  }
  return { ok: false, reason: "no usable signature" };
}

/** The caller's IP as seen behind Vercel or Cloudflare. */
export const clientIp = (headers) =>
  (
    headers.get("cf-connecting-ip") ||
    headers.get("x-real-ip") ||
    (headers.get("x-forwarded-for") || "").split(",")[0] ||
    ""
  ).trim();
