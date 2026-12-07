import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, siteUrl } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { businessMinutesBetween } from "@/lib/hours";
import { sendEmail, wrap, button } from "@/lib/email";
import { esc } from "@/lib/format";

export const maxDuration = 60;
// Called every ~5 minutes by a scheduler (GitHub Actions or Cloud Scheduler) with: Authorization: Bearer $CRON_SECRET
export async function GET(req) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return bad("Unauthorized", 401);
  const s = await getSettings();
  const snapDocs = await db().collection("requests").where("status", "==", "new").limit(200).get();
  const now = Date.now();
  let warned = 0, overdue = 0;
  for (const d of snapDocs.docs) {
    const r = snap(d);
    if (r.firstResponseAt) continue;
    const mins = businessMinutesBetween(r.createdMs || r.createdAt, now, s.schedule);
    const to = [...new Set([r.assignedEmail, ...(s.notifyEmails || [])].filter(Boolean))];
    const mail = (label) => sendEmail({ to, event: "sla", subject: `${label}: no response yet on ${r.ref}`, html: wrap(label, `<p>${esc(r.ref)} (${esc(r.divisionLabel || r.division)}) from ${esc(r.contact?.name)} has had no response for ${Math.round(mins)} working minutes. Target: ${s.responseTargetMinutes} minutes.</p>${button(`${siteUrl()}/admin/requests/${r.id}`, "Respond now")}`) });
    if (mins >= s.responseTargetMinutes && !r.sla?.overdue) { await mail("OVERDUE"); await d.ref.update({ "sla.overdue": true, "sla.warned": true }); overdue++; }
    else if (mins >= s.warnAfterMinutes && !r.sla?.warned) { await mail("Reminder"); await d.ref.update({ "sla.warned": true }); warned++; }
  }
  await db().collection("system").doc("health").set({ sla: { at: Date.now(), checked: snapDocs.size, warned, overdue } }, { merge: true }).catch(() => {});
  return json({ checked: snapDocs.size, warned, overdue });
}
