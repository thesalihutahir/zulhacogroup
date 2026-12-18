import "server-only";
import { db, FieldValue } from "./firebase-admin";

/** Append-only activity log. Never throws (logging must not break the action). */
export async function audit(actor, action, ref, detail = {}) {
  try {
    await db()
      .collection("activity")
      .add({
        at: FieldValue.serverTimestamp(),
        actor: actor
          ? { uid: actor.uid || null, email: actor.email || null, name: actor.name || null }
          : { system: true },
        action,
        ref,
        detail,
      });
  } catch (e) {
    console.error("audit failed", e);
  }
}
