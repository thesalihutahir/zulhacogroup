import { cronAuthorized } from "@/lib/cron";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, siteUrl } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { businessMinutesBetween } from "@/lib/hours";
import { sendEmail, wrap, button } from "@/lib/email";
import { esc } from "@/lib/format";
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
    const to = [...new Set([r.assignedEmail, ...(s.notifyEmails || [])].filter(Boolean))];
    const mail = (label) =>
      sendEmail({
        to,
        event: "sla",
        subject: `${label}: no response yet on ${r.ref}`,
        html: wrap(
          label,
          `<p>${esc(r.ref)} (${esc(r.divisionLabel || r.division)}) from ${esc(r.contact?.name)} has had no response for ${Math.round(mins)} working minutes. Target: ${s.responseTargetMinutes} minutes.</p>${button(`${siteUrl()}/admin/jobs/${r.id}`, "Respond now")}`
        ),
      });
    if (mins >= s.responseTargetMinutes && !r.sla?.overdue) {
      await mail("OVERDUE");
      await d.ref.update({ "sla.overdue": true, "sla.warned": true });
      overdue++;
    } else if (mins >= s.warnAfterMinutes && !r.sla?.warned) {
      await mail("Reminder");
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
