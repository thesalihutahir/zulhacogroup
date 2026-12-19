/**
 * Web Push, written on Web Crypto only (runs on Node 20+, Vercel and Cloudflare Workers; no extra package).
 * Standards: VAPID (RFC 8292) to say who sends, and aes128gcm payload encryption (RFC 8291 / RFC 8188) so only the
 * person's browser can read the message.
 * Keys: VAPID_PUBLIC_KEY = the 65-byte uncompressed P-256 public key, VAPID_PRIVATE_KEY = the 32-byte private
 * scalar, both base64url (scripts/vapid-keys.mjs makes a pair).
 */
const enc = new TextEncoder();
export const b64u = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
export const unb64u = (s) => {
  const b = atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
};
const subtle = () => globalThis.crypto.subtle;

/** A new VAPID key pair, as base64url strings. */
export async function newVapidKeys() {
  const k = await subtle().generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = new Uint8Array(await subtle().exportKey("raw", k.publicKey));
  const jwk = await subtle().exportKey("jwk", k.privateKey);
  return { publicKey: b64u(pub), privateKey: jwk.d };
}

/** The Authorization header for one push service (the JWT is signed for that service's origin, 12 hours). */
export async function vapidAuth(endpoint, { publicKey, privateKey, subject }) {
  const pub = unb64u(publicKey);
  const key = await subtle().importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: privateKey, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(
    enc.encode(
      JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })
    )
  );
  const sig = await subtle().sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${publicKey}`;
}

const hkdf = async (salt, ikm, info, bytes) => {
  const k = await subtle().importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
};

/** Encrypt a message for one subscription (keys.p256dh, keys.auth). Returns the request body. */
export async function encryptPayload(text, keys, { salt = crypto.getRandomValues(new Uint8Array(16)), local } = {}) {
  const uaPublic = unb64u(keys.p256dh),
    auth = unb64u(keys.auth);
  const as = local || (await subtle().generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));
  const asPublic = new Uint8Array(await subtle().exportKey("raw", as.publicKey));
  const ua = await subtle().importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: ua }, as.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await subtle().importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const plain = concat(enc.encode(text), new Uint8Array([2])); // 2 = the last (and only) record
  const cipher = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: nonce }, key, plain));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/** Send one push. Returns the HTTP status; 404 or 410 mean the subscription is gone and should be deleted. */
export async function sendPush(sub, message, vapid, { ttl = 86400, urgency = "normal" } = {}) {
  const body = await encryptPayload(JSON.stringify(message), sub.keys);
  const r = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuth(sub.endpoint, vapid),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttl),
      Urgency: urgency,
    },
    body,
  });
  return r.status;
}
