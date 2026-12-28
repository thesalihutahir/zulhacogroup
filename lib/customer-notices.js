import "server-only";
import { db, FieldValue, snap } from "./firebase-admin";
import { pushToCustomer } from "./push";
import { customerReminders } from "./core/customer-reminders.js";

// Reminders to customers: kept in `notices` (shown behind the bell in their account) and sent to the devices where they
// turned notifications on. No email is sent for a reminder.

/** Save each reminder once and send it. Returns how many were new. */
export async function remindCustomers(now = Date.now()) {
  const list = async (c, status) =>
    (await db().collection(c).where("status", "==", status).limit(300).get()).docs.map(snap);
  const [quotes, ...rest] = await Promise.all([
    list("quotes", "sent"),
    list("orders", "confirmed"),
    list("orders", "proof_sent"),
    list("orders", "ready"),
    db()
      .collection("orders")
      .where("debt", "==", true)
      .limit(300)
      .get()
      .then((s) => s.docs.map(snap)),
    list("invoices", "issued"),
    list("invoices", "part_paid"),
  ]);
  const orders = rest.slice(0, 4).flat(),
    invoices = rest.slice(4).flat();
  let sent = 0;
  for (const { id, ...n } of customerReminders({ quotes, orders, invoices }, now)) {
    try {
      await db()
        .collection("notices")
        .doc(id)
        .create({ ...n, createdMs: now, createdAt: FieldValue.serverTimestamp() });
    } catch (e) {
      if (/already exists/i.test(e.message || "")) continue; // reminded before
      throw e;
    }
    await pushToCustomer(n.email, { title: n.title, body: n.body, href: n.href, sound: "notify" });
    sent++;
  }
  return sent;
}

/** The latest message on a job, behind the bell: one line per job, the newest message replacing the one before. */
export const noteMessage = (r, said) =>
  db()
    .collection("notices")
    .doc(`${r.id}-message`)
    .set({
      email: r.customerEmail.toLowerCase(),
      kind: "message",
      ref: r.ref,
      title: "New message from Zulhaco",
      body: `${r.ref}: ${said}`.slice(0, 200),
      href: `/account/jobs/${encodeURIComponent(r.ref)}`,
      createdMs: Date.now(),
      createdAt: FieldValue.serverTimestamp(),
    });

/** One customer's reminders and messages for the bell page, in the same shape as the happenings (lib/core/client-view.js). */
export async function noticesFor(email) {
  const ICON = { quote: "quote", pay: "wallet", owed: "wallet", proof: "image", ready: "check", message: "send" };
  return (await db().collection("notices").where("email", "==", email).limit(200).get()).docs.map(snap).map((n) => ({
    key: n.id,
    title: n.title,
    job: n.body.replace(/\.$/, ""),
    icon: ICON[n.kind] || "bell",
    at: n.createdMs,
    href: n.href,
    reminder: true,
  }));
}
