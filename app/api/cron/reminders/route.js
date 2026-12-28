import { cronAuthorized } from "@/lib/cron";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, siteUrl } from "@/lib/api";
import { adminUrl } from "@/lib/core/division-address.js";
import { notifyCapability, staffWith } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { esc } from "@/lib/format";
import { daysUntil, dueStep, FILING_STEPS, DOC_STEPS } from "@/lib/core/reminders.js";
import { todayISO } from "@/lib/core/metrics.js";
import { remindCustomers } from "@/lib/customer-notices";
import { emptyMailBins } from "@/lib/mail";
import { LEAD_KEEP_DAYS } from "@/lib/core/lead.js";
export const maxDuration = 60;
// Called once a day: reminds staff about filing deadlines and expiring documents, reminds customers about what waits for
// them, and tidies old notifications. Reminders are notifications. Only the company's own legal dates (annual returns, tax,
// expiring papers) are emailed too, in one email a day at most.
export async function GET(req) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  const today = todayISO(),
    now = Date.now();
  let sent = 0;
  const legal = [];
  const items = [
    ...(await db().collection("filings").where("status", "==", "open").limit(200).get()).docs
      .map(snap)
      .map((x) => ({ ...x, col: "filings", date: x.dueDate, steps: FILING_STEPS, what: "Deadline" })),
    ...(await db().collection("companyDocs").limit(200).get()).docs
      .map(snap)
      .filter((x) => x.expiresOn)
      .map((x) => ({ ...x, col: "companyDocs", date: x.expiresOn, steps: DOC_STEPS, what: "Expiry" })),
  ];
  for (const it of items) {
    const days = daysUntil(it.date, today),
      step = dueStep(days, it.steps, it.reminded || [], it.lastOverdueMs || 0, now);
    if (step === null) continue;
    const label =
      step === "overdue" ? `OVERDUE by ${-days} day(s)` : days === 0 ? "due today" : `due in ${days} day(s)`;
    await notifyCapability("governance:filings", null, {
      title: `${it.what}: ${it.title}`,
      body: label,
      href: "/admin/governance",
      type: "approval",
    });
    legal.push([it.title, label]);
    await db()
      .collection(it.col)
      .doc(it.id)
      .update(step === "overdue" ? { lastOverdueMs: now } : { reminded: FieldValue.arrayUnion(step) });
    sent++;
  }
  if (legal.length) {
    const [people, s] = await Promise.all([staffWith("governance:filings").catch(() => []), getSettings()]);
    await sendEmail({
      to: [
        ...new Set(
          [...people.map((p) => p.email), ...(s.notifyEmails || [])].filter(Boolean).map((e) => e.toLowerCase())
        ),
      ],
      event: "company.deadlines",
      subject: legal.length === 1 ? `${legal[0][0]}: ${legal[0][1]}` : `${legal.length} company deadlines need you`,
      html: wrap(
        "Company deadlines",
        `<ul>${legal.map(([t, l]) => `<li><strong>${esc(t)}</strong>: ${esc(l)}</li>`).join("")}</ul>${button(new URL(adminUrl("/admin/governance"), siteUrl()).href, "Open company papers")}`
      ),
    });
  }
  const customers = await remindCustomers(now).catch((e) => {
    console.error("customer reminders", e.message);
    return 0;
  });
  // tidy: read notifications older than 60 days
  const old = await db().collection("inbox").where("read", "==", true).limit(200).get(),
    cutoff = now - 60 * 86400000;
  const gone = old.docs.filter((d) => (d.data().createdMs || 0) < cutoff);
  await Promise.all(gone.map((d) => d.ref.delete()));
  const notes = await db().collection("notices").orderBy("createdMs").limit(200).get();
  const notesOld = notes.docs.filter((d) => (d.data().createdMs || 0) < cutoff);
  await Promise.all(notesOld.map((d) => d.ref.delete()));
  // tidy: remembered answers for repeated requests (kept 7 days), and donations started but never paid (kept 14 days)
  const idem = await db().collection("idempotency").limit(300).get();
  const idemOld = idem.docs.filter((d) => (d.data().at || 0) < now - 7 * 86400000);
  await Promise.all(idemOld.map((d) => d.ref.delete()));
  const pend = await db().collection("donations").where("status", "==", "pending").limit(300).get();
  const pendOld = pend.docs.filter(
    (d) =>
      /^DON-/.test(d.id) &&
      (d.data().createdAt?.toMillis?.() || d.data().createdAt?._seconds * 1000 || now) < now - 14 * 86400000
  );
  await Promise.all(pendOld.map((d) => d.ref.delete()));
  // tidy: website call-back requests nobody handled (they hold a phone number)
  const leads = await db().collection("leads").limit(300).get();
  const leadsOld = leads.docs.filter((d) => (d.data().createdMs || now) < now - LEAD_KEEP_DAYS * 86400000);
  await Promise.all(leadsOld.map((d) => d.ref.delete()));
  // tidy: emails that have been in the bin for a month
  await emptyMailBins(now).catch((e) => console.error("email bin", e.message));
  await db()
    .collection("system")
    .doc("health")
    .set(
      {
        reminders: {
          at: now,
          sent,
          customers,
          tidied: gone.length + idemOld.length + pendOld.length + leadsOld.length,
        },
      },
      { merge: true }
    )
    .catch(() => {});
  return json({ sent, customers, tidied: gone.length });
}
