import { cronAuthorized } from "@/lib/cron";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { businessMinutesBetween } from "@/lib/hours";
import { notifyCapability, notifyDirectors, notifyUser } from "@/lib/notify";
import { checkAttempt } from "@/lib/payments";
import { sweepTransfers } from "@/lib/pay-accounts";
import { checkMoney } from "@/lib/money-check";

export const maxDuration = 60;
// Called every 5 minutes by Cloudflare (live/jobs.js) with: Authorization: Bearer $CRON_SECRET
export async function GET(req) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  const s = await getSettings();
  const snapDocs = await db().collection("requests").where("status", "==", "new").limit(200).get();
  const now = Date.now();
  let warned = 0,
    overdue = 0;
  for (const d of snapDocs.docs) {
    const r = snap(d);
    if (r.firstResponseAt) continue;
    const mins = businessMinutesBetween(r.createdMs || r.createdAt, now, s.schedule);
    const note = (title) => ({
      title,
      body: `${r.ref} from ${r.contact?.name || "a customer"} has waited ${Math.round(mins)} working minutes. The target is ${s.responseTargetMinutes}.`,
      href: `/admin/jobs/${r.id}`,
      type: "request",
    });
    // First the person it was given to (or everyone who can answer it); once it is late, the directors too.
    const tell = async (title) =>
      r.assignedTo ? notifyUser(r.assignedTo, note(title)) : notifyCapability("requests:edit", r.division, note(title));
    if (mins >= s.responseTargetMinutes && !r.sla?.overdue) {
      await tell("Late reply to a customer");
      await notifyDirectors(note("Late reply to a customer"), { excludeUid: r.assignedTo });
      await d.ref.update({ "sla.overdue": true, "sla.warned": true });
      overdue++;
    } else if (mins >= s.warnAfterMinutes && !r.sla?.warned) {
      await tell("A customer is waiting for a reply");
      await d.ref.update({ "sla.warned": true });
      warned++;
    }
  }
  // Online payments still pending after 15 minutes: ask Paystack, so a missed webhook or an interrupted settlement is finished.
  let payments = 0;
  try {
    const ps = await db().collection("paymentAttempts").where("status", "==", "pending").limit(50).get();
    for (const d of ps.docs) {
      const a = d.data();
      if (now - (a.createdMs || 0) > 15 * 60000 && now - (a.createdMs || 0) < 3 * 864e5) {
        await checkAttempt(d.id).catch(() => {});
        payments++;
      }
    }
    // Payments held as "wrong amount" before we allowed for Paystack's fee being added on top: check each once more,
    // oldest first, so the first of two payments is the one that pays the invoice.
    const held = await db().collection("paymentAttempts").where("status", "==", "amount_mismatch").limit(50).get();
    const again = held.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((a) => !a.amountChecked && now - (a.createdMs || 0) < 3 * 864e5)
      .sort((a, b) => a.createdMs - b.createdMs);
    for (const a of again) {
      await checkAttempt(a.id).catch(() => {});
      payments++;
    }
    payments += await sweepTransfers(now);
  } catch (e) {
    console.error("cron payments", e.message);
  }
  const money = await checkMoney().catch((e) => {
    console.error("cron money", e.message);
    return null;
  });
  await db()
    .collection("system")
    .doc("health")
    .set({ sla: { at: Date.now(), checked: snapDocs.size, warned, overdue, payments, money } }, { merge: true })
    .catch(() => {});
  return json({ checked: snapDocs.size, warned, overdue, payments });
}
