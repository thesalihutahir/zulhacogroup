import "server-only";
import { db } from "./firebase-admin";

// When Paystack last reached us, so that the set-up page can show that both addresses work without anyone reading
// a log. Never holds a key, a name or an amount.
const ref = () => db().collection("system").doc("paystack");

/** kind: "notice" (webhook) or "question" (transfer approval). Never throws: it must not hold up an answer. */
export async function heard(kind, data = {}) {
  try {
    // Paystack waits only a few seconds for an answer, so a slow database may cost this note but never the answer.
    await Promise.race([
      ref().set({ [kind]: { ms: Date.now(), ...data } }, { merge: true }),
      new Promise((done) => setTimeout(done, 800)),
    ]);
  } catch (e) {
    console.error("paystack health", e.message);
  }
}
export async function lastHeard() {
  const d = await ref().get();
  return d.exists ? d.data() : {};
}
