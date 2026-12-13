import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, siteUrl } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { notifyCapability } from "@/lib/notify";
import { daysUntil, dueStep, FILING_STEPS, DOC_STEPS } from "@/lib/core/reminders.js";
import { todayISO } from "@/lib/core/metrics.js";
import { esc } from "@/lib/format";

export const maxDuration = 60;
// Called once a day: reminds about filing deadlines and expiring documents, and tidies old read notifications.
export async function GET(req) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return bad("Unauthorized", 401);
  const s = await getSettings(), today = todayISO(), now = Date.now();
  let sent = 0;
  const items = [
    ...(await db().collection("filings").where("status", "==", "open").limit(200).get()).docs.map(snap).map((x) => ({ ...x, col: "filings", date: x.dueDate, steps: FILING_STEPS, what: "Deadline" })),
    ...(await db().collection("companyDocs").limit(200).get()).docs.map(snap).filter((x) => x.expiresOn).map((x) => ({ ...x, col: "companyDocs", date: x.expiresOn, steps: DOC_STEPS, what: "Expiry" })),
  ];
  for (const it of items) {
    const days = daysUntil(it.date, today), step = dueStep(days, it.steps, it.reminded || [], it.lastOverdueMs || 0, now);
    if (step === null) continue;
    const label = step === "overdue" ? `OVERDUE by ${-days} day(s)` : days === 0 ? "due today" : `due in ${days} day(s)`;
    await sendEmail({ to: s.notifyEmails, event: "governance.reminder", subject: `${it.what}: ${it.title} ${label}`, html: wrap(`${it.what} reminder`, `<p><strong>${esc(it.title)}</strong> is ${esc(label)} (${esc(it.date)}).</p>${button(`${siteUrl()}/admin/governance`, "Open governance")}`) });
    await notifyCapability("governance:filings", null, { title: `${it.what}: ${it.title}`, body: label, href: "/admin/governance", type: "approval" });
    await db().collection(it.col).doc(it.id).update(step === "overdue" ? { lastOverdueMs: now } : { reminded: FieldValue.arrayUnion(step) });
    sent++;
  }
  // tidy: read notifications older than 60 days
  const old = await db().collection("inbox").where("read", "==", true).limit(200).get(), cutoff = now - 60 * 86400000;
  const gone = old.docs.filter((d) => (d.data().createdMs || 0) < cutoff); await Promise.all(gone.map((d) => d.ref.delete()));
  await db().collection("system").doc("health").set({ reminders: { at: now, sent, tidied: gone.length } }, { merge: true }).catch(() => {});
  return json({ sent, tidied: gone.length });
}
