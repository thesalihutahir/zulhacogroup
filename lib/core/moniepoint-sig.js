// Moniepoint webhook check (pure, testable). Its guide: signature = base64(HMAC-SHA256(secret, id__timestamp__body)).
// https://teamapt.atlassian.net/wiki/spaces/EI/pages/1492648078/Webhooks
import crypto from "crypto";

const eq = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Returns { ok, reason }. The time is not checked: Moniepoint repeats a missed alert later, and a repeat is
 *  recognised by its id. */
export function verifyMoniepoint({ raw, id, timestamp, signature, secret }) {
  if (!id || !timestamp || !signature) return { ok: false, reason: "no signature" };
  const expect = crypto
    .createHmac("sha256", String(secret).trim())
    .update(`${id}__${timestamp}__${raw}`)
    .digest("base64");
  return eq(String(signature).trim(), expect) ? { ok: true } : { ok: false, reason: "bad signature" };
}
