import "server-only";
import crypto from "crypto";
import { db, FieldValue } from "./firebase-admin";

/**
 * Wrap a POST handler so a repeated request with the same Idempotency-Key returns the first answer instead of
 * running again. Used by actions the admin app may send twice (offline outbox replays, double taps, flaky networks).
 * Only successful answers are remembered; failures may be retried. Keys are kept for 7 days.
 */
export function idempotent(handler, scope) {
  return async (req, ctx) => {
    const key = req.headers.get("idempotency-key");
    if (!key || key.length < 8 || key.length > 100) return handler(req, ctx);
    const path = new URL(req.url).pathname;
    const id = crypto.createHash("sha256").update(`${scope}|${path}|${key}`).digest("hex").slice(0, 40);
    const ref = db().collection("idempotency").doc(id);
    try {
      const seen = await ref.get();
      if (seen.exists && seen.data().body) return new Response(seen.data().body, { status: seen.data().status || 200, headers: { "content-type": "application/json", "idempotent-replay": "true" } });
    } catch {}
    const res = await handler(req, ctx);
    if (res.ok) {
      try {
        const body = await res.clone().text();
        if (body.length < 20000) await ref.set({ status: res.status, body, path, at: Date.now(), expiresAt: new Date(Date.now() + 7 * 864e5), createdAt: FieldValue.serverTimestamp() });
      } catch {}
    }
    return res;
  };
}
