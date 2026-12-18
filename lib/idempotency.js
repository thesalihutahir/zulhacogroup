import "server-only";
import crypto from "crypto";
import { db, FieldValue } from "./firebase-admin";

/**
 * Wrap a POST handler so a repeated request with the same Idempotency-Key returns the first answer instead of
 * running again. Used by actions the admin app may send twice (offline outbox replays, double taps, flaky networks).
 * The key is claimed before the action runs, so simultaneous copies run once (the other gets 409).
 * Only successful answers are remembered; failures release the key so they may be retried. Keys are kept for 7 days.
 */
export function idempotent(handler, scope) {
  return async (req, ctx) => {
    const key = req.headers.get("idempotency-key");
    if (!key || key.length < 8 || key.length > 100) return handler(req, ctx);
    const path = new URL(req.url).pathname;
    const id = crypto.createHash("sha256").update(`${scope}|${path}|${key}`).digest("hex").slice(0, 40);
    const ref = db().collection("idempotency").doc(id);
    // Claim the key first (create fails if it exists), so two copies arriving together cannot both run.
    try {
      await ref.create({
        state: "running",
        path,
        at: Date.now(),
        expiresAt: new Date(Date.now() + 7 * 864e5),
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (e) {
      if (!/already exists|ALREADY_EXISTS/i.test(e.message || "")) return handler(req, ctx); // database hiccup: behave as before
      const seen = await ref.get().catch(() => null),
        d = seen?.exists ? seen.data() : null;
      if (d?.body)
        return new Response(d.body, {
          status: d.status || 200,
          headers: { "content-type": "application/json", "idempotent-replay": "true" },
        });
      if (d?.state === "running" && Date.now() - (d.at || 0) < 60000)
        return new Response(
          JSON.stringify({ error: "This action is already being processed. Check again in a moment." }),
          {
            status: 409,
            headers: { "content-type": "application/json", "idempotent-busy": "true", "retry-after": "5" },
          }
        );
      // a stale claim (the first try failed or crashed): take it over and run
      await ref
        .set({
          state: "running",
          path,
          at: Date.now(),
          expiresAt: new Date(Date.now() + 7 * 864e5),
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }
    const res = await handler(req, ctx);
    try {
      if (res.ok) {
        const body = await res.clone().text();
        await ref.set({
          state: "done",
          status: res.status,
          body: body.length < 20000 ? body : null,
          path,
          at: Date.now(),
          expiresAt: new Date(Date.now() + 7 * 864e5),
          createdAt: FieldValue.serverTimestamp(),
        });
      } else await ref.delete(); // failures may be retried with the same key
    } catch {}
    return res;
  };
}
