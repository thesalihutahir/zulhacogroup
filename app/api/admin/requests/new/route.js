import { z } from "zod";
import { assignSales } from "@/lib/jobs";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, newSalt, trackUrl } from "@/lib/api";
import { nextRef } from "@/lib/refs";
import { getDivision } from "@/lib/content";
import { DIVISION_CODES } from "@/lib/constants";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { esc } from "@/lib/format";
import { idempotent } from "@/lib/idempotency";

const schema = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES),
  serviceSlug: z.string().max(100).optional().nullable(),
  serviceTitle: z.string().max(200).optional().nullable(),
  source: z.enum(["walk-in", "phone", "whatsapp", "website", "referral", "other"]).default("walk-in"),
  contact: z.object({
    name: z.string().min(2).max(120),
    phone: z.string().min(7).max(30),
    email: z.string().email().max(160).optional().or(z.literal("")),
    organisation: z.string().max(160).optional().nullable(),
  }),
  leadId: z.string().max(60).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  deadline: z.string().max(40).optional().nullable(),
  notes: z.string().min(2).max(3000),
});

// Staff record a request on behalf of a customer who came in, phoned or messaged.
async function handlePOST(req) {
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the customer and request details.");
  const b = p.data;
  const g = await staffGuard("requests:create", b.division);
  if (g.error) return g.error;
  const staff = g.staff,
    now = Date.now();
  const email = b.contact.email ? b.contact.email.toLowerCase() : null;
  const ref = await nextRef(b.division),
    salt = newSalt();
  const label = b.division === "group" ? "Zulhaco Group" : getDivision(b.division)?.name || b.division;
  const doc = db().collection("requests").doc();
  const who = staff.name || staff.email;
  await doc.set({
    ref,
    division: b.division,
    divisionLabel: label,
    serviceSlug: b.serviceSlug || null,
    serviceTitle: b.serviceTitle || null,
    answers: { notes: b.notes },
    artworkStatus: null,
    deadline: b.deadline || null,
    delivery: null,
    city: b.city || null,
    contact: { name: b.contact.name, organisation: b.contact.organisation || null, phone: b.contact.phone, email },
    customerEmail: email,
    salt,
    source: b.source,
    assisted: true,
    createdByStaff: staff.uid,
    status: "contacted",
    assignedTo: staff.uid,
    assignedName: who,
    assignedEmail: staff.email || null,
    createdAt: FieldValue.serverTimestamp(),
    createdMs: now,
    firstResponseAt: FieldValue.serverTimestamp(),
    firstResponseMs: now,
    sla: { warned: false, overdue: false },
    history: [{ at: now, by: who, to: "contacted", note: `Created by staff (${b.source})` }],
  });
  const cid = email ? email.replace(/\//g, "_") : `phone:${b.contact.phone.replace(/\D/g, "")}`;
  await db()
    .collection("customers")
    .doc(cid)
    .set(
      {
        email,
        name: b.contact.name,
        phone: b.contact.phone,
        organisation: b.contact.organisation || null,
        city: b.city || null,
        lastRequestAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  if (email)
    await sendEmail({
      to: email,
      event: "request.confirmation",
      subject: `We recorded your request ${ref}`,
      html: wrap(
        "We recorded your request",
        `<p>Hello ${esc(b.contact.name)},</p><p>Your reference number is <strong>${ref}</strong>. You can follow it in your account: sign in with this email address.</p>${button(trackUrl({ ref, customerEmail: email, salt }), "See your request")}`
      ),
    });
  // Recorded from a website call-back request: that request is done, and its copy of the number goes.
  if (b.leadId)
    await db()
      .collection("leads")
      .doc(b.leadId)
      .delete()
      .catch(() => {});
  // Kept by whoever recorded it if they are in Sales; otherwise it goes to the least busy Sales person.
  await assignSales({ id: doc.id, ref, division: b.division, contact: b.contact }, { prefer: staff.uid });
  await audit(
    staff,
    "request.created_by_staff",
    { id: doc.id, ref },
    { division: b.division, source: b.source, fromLead: b.leadId || null }
  );
  return json({ ok: true, id: doc.id, ref });
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "requests.new");
