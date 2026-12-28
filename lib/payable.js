import "server-only";
import { db, snap } from "./firebase-admin";
import { customerAuth, loadRequest } from "./api";
import { getCustomer } from "./session";
import { outstandingMinor } from "./core/invoice.js";

/** What is being paid, checked against who is asking. Returns { kind, id, number, division, amountKobo, email, signedInEmail } or { error, status }. */
export async function resolvePayable(req, b) {
  if (b?.kind === "invoice") {
    const s = await db()
      .collection("invoices")
      .where("number", "==", String(b.number || ""))
      .limit(1)
      .get();
    if (s.empty) return { error: "Invoice not found", status: 404 };
    const inv = snap(s.docs[0]),
      r = await loadRequest(inv.requestId);
    if (!r || !(await customerAuth(req, r, b.k))) return { error: "Not authorised", status: 403 };
    const out = outstandingMinor(inv);
    if (!["issued", "part_paid"].includes(inv.status) || out <= 0)
      return { error: "This invoice has nothing left to pay.", status: 409 };
    const email = inv.customerEmail || r.customerEmail;
    if (!email) return { error: "This invoice has no email address on file for the receipt.", status: 400 };
    const sess = await getCustomer(),
      signedInEmail =
        sess && sess.staff !== true && sess.email?.toLowerCase() === String(email).toLowerCase()
          ? sess.email.toLowerCase()
          : null;
    return {
      kind: "invoice",
      id: inv.id,
      number: inv.number,
      division: inv.division,
      amountKobo: out,
      email,
      name: r.contact?.name || null,
      signedInEmail,
      label: `Invoice ${inv.number}`,
    };
  }
  if (b?.kind === "donation") {
    const d = await db()
      .collection("donations")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists || d.data().status !== "pending" || d.data().key !== String(b.k || ""))
      return { error: "Donation not found", status: 404 };
    const x = d.data();
    return {
      kind: "donation",
      id: d.id,
      number: d.id,
      division: "aid",
      amountKobo: Math.round(x.amount * 100),
      email: x.email,
      name: x.anonymous ? null : x.name || null,
      signedInEmail: null,
      recurring: x.recurring || null,
      label: "Donation to Zulhaco Aid",
    };
  }
  return { error: "Unknown payment", status: 400 };
}
