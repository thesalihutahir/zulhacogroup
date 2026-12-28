// Short signed notes the server hands out and later recognises: a pass to a live room, or a receipt for a chat upload.
// Plain Web Crypto and no other imports, because the live rooms (live/) run outside Next.js. A note is signed for one
// purpose, so it can never stand in for a sign-in session or for another kind of note.
const enc = new TextEncoder();
const b64u = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const bytes = (s) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) =>
    c.charCodeAt(0)
  );
const key = (secret, use) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [use]);

export async function signNote(secret, purpose, data, seconds) {
  const body = b64u(enc.encode(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + seconds })));
  const sig = await crypto.subtle.sign("HMAC", await key(secret, "sign"), enc.encode(`${purpose}:${body}`));
  return `${body}.${b64u(sig)}`;
}
/** The data in a note, or null when it is forged, for another purpose, or too old. */
export async function readNote(secret, purpose, note) {
  try {
    const [body, sig] = String(note || "").split(".");
    if (!secret || !body || !sig) return null;
    const ok = await crypto.subtle.verify(
      "HMAC",
      await key(secret, "verify"),
      bytes(sig),
      enc.encode(`${purpose}:${body}`)
    );
    if (!ok) return null;
    const d = JSON.parse(new TextDecoder().decode(bytes(body)));
    return d.exp > Date.now() / 1000 ? d : null;
  } catch {
    return null;
  }
}
