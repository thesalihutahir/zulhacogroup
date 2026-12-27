import site from "./site.json";
import { naira } from "./format";

/** The bank accounts a customer pays into: what is saved in Settings, otherwise the division's own account. */
export const banksFor = (s, division) =>
  s.bankDetails?.length
    ? s.bankDetails
    : site.company.bankAccounts?.[division]
      ? [site.company.bankAccounts[division]]
      : [];
/** Bank lines for a document's "Payment details" column. */
export const paymentLines = (s, division, ref) => {
  const banks = banksFor(s, division);
  if (!banks.length) return [];
  return [
    ...banks.flatMap((b, i) => [
      ...(i ? [["", ""]] : []),
      ["Bank", b.bank],
      ["Account name", b.accountName],
      ["Account no.", b.accountNumber],
    ]),
    ...(ref ? [["Reference", ref]] : []),
  ];
};
export const itemRows = (items) =>
  items.map((i) => [i.description, i.qty, naira(i.unitPrice), naira(i.qty * i.unitPrice)]);
/** "2027-01-02" → "2 Jan 2027" for documents. Anything else is returned as it is. */
export const docDate = (v) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v || "")
    ? new Date(`${v}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : v;

const METHOD = {
  transfer: "Bank transfer",
  cash: "Cash",
  paystack: "Online (Paystack)",
  card: "Card",
  pos: "POS card",
  jaiz: "Bank transfer",
};
const msOf = (v) => (v?.toMillis ? v.toMillis() : v?._seconds ? v._seconds * 1000 : Number(v) || null);
/** A Firestore time or milliseconds → "19 Dec 2026" (Lagos time). */
export const dayOf = (v) => {
  const ms = msOf(v);
  return ms ? docDate(new Date(ms + 3600000).toISOString().slice(0, 10)) : "";
};
const customerLines = (inv) =>
  [inv.customer?.name, inv.customer?.organisation, inv.customer?.phone, inv.customerEmail].filter(Boolean);
const bankSide = (s, division, label = "Payment details") => {
  const lines = paymentLines(s, division).filter(([k]) => k);
  return lines.length ? { label, lines } : null;
};

/** An invoice. `payUrl` (the customer's pay link) goes in the QR code. */
export const invoiceDoc = (inv, settings, { outstanding, status, payUrl }) => ({
  division: inv.division,
  title: "Invoice",
  subtitle: outstanding > 0 ? `Amount due ${naira(outstanding)}` : "Paid in full. Thank you.",
  panel: [
    ["Date", dayOf(inv.createdMs ?? inv.createdAt)],
    ["Due date", docDate(inv.dueDate) || "On receipt"],
    ["Status", status],
  ],
  to: { label: "Billed to", lines: customerLines(inv) },
  boxes: [
    ["Order no.", inv.ref || "–"],
    ["Invoice no.", inv.number],
  ],
  side: bankSide(settings, inv.division, "Payment method"),
  qr: payUrl && outstanding > 0 ? { url: payUrl, caption: "Scan to pay by card, transfer or USSD" } : null,
  rows: itemRows(inv.items || []),
  totals: [
    ["Subtotal", inv.net ?? inv.total],
    ...(inv.vat ? [[`VAT (${inv.vatRate}%)`, inv.vat]] : []),
    ...(inv.paid ? [["Paid", -inv.paid]] : []),
    ...(inv.credited ? [["Credit notes", -inv.credited]] : []),
    ["Amount due", outstanding, true],
  ],
  notes: inv.notes,
  thanks: "Thank you for your business",
  terms: `Use the invoice number ${inv.number} as your transfer reference. Work is released once the invoice is paid.`,
});

/** A receipt for what has been paid on an invoice: one line per payment, and what is still owed. */
export const receiptDoc = (inv, payments, settings, outstanding, check) => ({
  division: inv.division,
  title: "Receipt",
  subtitle:
    outstanding > 0 ? `Part payment received. ${naira(outstanding)} still to pay.` : "Payment received. Thank you.",
  panel: [
    ["Date paid", dayOf(payments[payments.length - 1]?.at) || "–"],
    ["Method", METHOD[payments[payments.length - 1]?.method] || "–"],
    ...(check?.collect ? [["Collection code", check.collect]] : []),
  ],
  to: { label: "Received from", lines: customerLines(inv) },
  boxes: [
    ["Receipt no.", inv.number.replace(/^INV/, "RCT")],
    ["For invoice", inv.number],
  ],
  side: bankSide(settings, inv.division, "Paid into"),
  qr: check ? { url: check.url, caption: "Scan to check this receipt is genuine", code: check.code } : null,
  columns: ["Date", "Method", "Reference", "Amount"],
  rows: payments.map((p) => [dayOf(p.at) || "–", METHOD[p.method] || p.method, p.reference || "–", naira(p.amount)]),
  totals: [
    ["Invoice total", inv.total],
    ...(outstanding > 0 ? [["Still to pay", outstanding]] : []),
    ["Total received", inv.paid, true],
  ],
  thanks: "Thank you for your payment",
  terms: "This receipt confirms only the payments listed above. Keep it for your records.",
});

/** A credit note: money taken off an invoice (a refund or a cancelled part). */
export const creditDoc = (cn, inv, settings, check) => ({
  division: inv.division,
  title: "Credit note",
  subtitle: `${naira(cn.total)} credited against ${inv.number}`,
  panel: [
    ["Date", dayOf(cn.createdAt) || "–"],
    ["Reason", cn.reason || "–"],
  ],
  to: { label: "Issued to", lines: customerLines(inv) },
  boxes: [
    ["Credit no.", cn.number],
    ["Against", inv.number],
  ],
  side: { label: "Refund", lines: ["Paid back the way you paid,", "or kept as credit for your next job."] },
  qr: check ? { url: check.url, caption: "Scan to check this credit note is genuine", code: check.code } : null,
  rows: [[cn.reason || "Credit", 1, naira(cn.net ?? cn.total), naira(cn.net ?? cn.total)]],
  totals: [...(cn.vat ? [["VAT", cn.vat]] : []), ["Invoice total", inv.total], ["Credit", cn.total, true]],
  thanks: "We are sorry for the trouble",
  terms: "This credit note reduces what you owe on the invoice above.",
});
