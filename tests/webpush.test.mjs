import test from "node:test";
import assert from "node:assert/strict";
import { newVapidKeys, vapidAuth, encryptPayload, unb64u, b64u } from "../lib/core/webpush.js";

const subtle = crypto.subtle;
const hkdf = async (salt, ikm, info, n) =>
  new Uint8Array(
    await subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]),
      n * 8
    )
  );

test("VAPID header is a valid ES256 JWT for the push service origin", async () => {
  const k = await newVapidKeys();
  const h = await vapidAuth("https://fcm.googleapis.com/fcm/send/abc", { ...k, subject: "mailto:a@b.c" });
  const [, t, key] = h.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(key, k.publicKey);
  const [head, body, sig] = t.split(".");
  assert.equal(JSON.parse(new TextDecoder().decode(unb64u(body))).aud, "https://fcm.googleapis.com");
  const pub = await subtle.importKey("raw", unb64u(k.publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, [
    "verify",
  ]);
  const ok = await subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    pub,
    unb64u(sig),
    new TextEncoder().encode(`${head}.${body}`)
  );
  assert.ok(ok);
});

test("a browser holding the subscription keys can decrypt the message (RFC 8291 round trip)", async () => {
  // The "browser": its own ECDH key pair and auth secret.
  const ua = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const uaPublic = new Uint8Array(await subtle.exportKey("raw", ua.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const body = await encryptPayload('{"title":"Hello"}', { p256dh: b64u(uaPublic), auth: b64u(auth) });
  const salt = body.slice(0, 16),
    idlen = body[20],
    asPublic = body.slice(21, 21 + idlen),
    cipher = body.slice(21 + idlen);
  const as = await subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: as }, ua.privateKey, 256));
  const enc = new TextEncoder();
  const info = new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(auth, shared, info, 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, cipher));
  assert.equal(plain[plain.length - 1], 2);
  assert.equal(new TextDecoder().decode(plain.slice(0, -1)), '{"title":"Hello"}');
});
