import "server-only";
import { assignSales } from "./jobs";
import { db, FieldValue } from "./firebase-admin";
import { newSalt, trackUrl } from "./api";
import { nextRef } from "./refs";
import { getDivision } from "./content";
import { sendEmail, wrap, button } from "./email";
import { audit } from "./audit";
import { customerDocId } from "./core/customers.js";
import { esc } from "./format";

/**
 * Staff record a customer who came in, phoned or messaged: the request, the customer record and the Sales person.
 * `extra` adds fields to the request (the job's summary, for example). `tell: false` skips the "we recorded your
 * request" email when another message (a quote or a receipt) follows at once. Returns the stored request with its id.
 */
export async function createStaffRequest(b, staff, { extra = {}, tell = true } = {}) {
  const now = Date.now();
  const email = b.contact.email ? b.contact.email.toLowerCase() : null;
  const ref = await nextRef(b.division),
    salt = newSalt();
  const label = b.division === "group" ? "Zulhaco Group" : getDivision(b.division)?.name || b.division;
  const doc = db().collection("requests").doc();
  const who = staff.name || staff.email;
  const request = {
    ref,
    division: b.division,
    divisionLabel: label,
    serviceSlug: b.serviceSlug || null,
    serviceTitle: b.serviceTitle || null,
    answers: b.notes ? { notes: b.notes } : {},
    artworkStatus: null,
    deadline: b.deadline || null,
    delivery: (b.source || "walk-in") === "walk-in" ? "collection" : null, // they came to the shop, so they collect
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
    ...extra,
  };
  await doc.set(request);
  const cid = customerDocId({ email, phone: b.contact.phone });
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
  if (email && tell)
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
  const sales = await assignSales({ id: doc.id, ref, division: b.division, contact: b.contact }, { prefer: staff.uid });
  await audit(
    staff,
    "request.created_by_staff",
    { id: doc.id, ref },
    { division: b.division, source: b.source, fromLead: b.leadId || null }
  );
  return {
    ...request,
    id: doc.id,
    ...(sales ? { assignedTo: sales.uid, assignedName: sales.name, assignedEmail: sales.email } : {}),
  };
}
