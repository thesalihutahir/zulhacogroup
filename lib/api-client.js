import { queueable, enqueue, newKey } from "@/lib/offline/outbox";

/** POST JSON. An error with `noAnswer` means the server may have done it all the same. Admin actions carry an Idempotency-Key; front-desk actions taken offline are saved and sent later. */
export async function post(url, body, token) {
  const admin = url.startsWith("/api/admin/"),
    key = admin ? newKey() : null;
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(key ? { "Idempotency-Key": key } : {}),
  };
  const label = admin ? queueable(url, body) : null;
  if (label && typeof navigator !== "undefined" && navigator.onLine === false) {
    await enqueue({ url, body, key, label });
    return { ok: true, queued: true, message: "Saved on this device. It will be sent when you are back online." };
  }
  let r;
  try {
    r = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (e) {
    if (label) {
      await enqueue({ url, body, key, label });
      return { ok: true, queued: true, message: "No connection. Saved on this device and will be sent automatically." };
    }
    throw Object.assign(
      new Error("No connection. This action needs the internet; please try again when you are back online."),
      { noAnswer: true }
    );
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(new Error(j.error || "Something went wrong. Please try again."), {
      status: r.status,
      code: j.code || null,
      noAnswer: !j.error && r.status >= 500,
    });
  return j;
}
