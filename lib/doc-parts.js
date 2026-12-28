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
      ["Account number", b.accountNumber],
      ["Account name", b.accountName],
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
  [
    ...new Set([inv.customer?.organisation || inv.customer?.name, inv.customer?.name]),
    inv.customer?.phone,
    inv.customerEmail,
  ].filter(Boolean);
export const receiptNo = (invoiceNumber) => String(invoiceNumber).replace(/^INV/, "RCT");

/** A price offer. `url` is where the customer opens and accepts it. */
export const quoteDoc = (q, r, url) => {
  const accepted = q.status === "accepted";
  return {
    division: r.division,
    title: "Quotation",
    subtitle: accepted
      ? "Accepted. Thank you."
      : `Price offer for your ${r.divisionLabel || ""} job`.replace("  ", " "),
    lead: ["Total", naira(q.total)],
    panel: [
      ["Date", dayOf(q.sentAt || q.createdAt) || "–"],
      ["Valid until", dayOf(q.validUntil) || "–"],
    ],
    to: { label: "Prepared for", lines: customerLines({ customer: r.contact, customerEmail: r.customerEmail }) },
    boxes: [
      ["Quote number", r.ref],
      ["Version", String(q.version || 1)],
    ],
    side: !accepted && {
      label: "How it goes",
      steps: true,
      lines: [
        ["1", "Accept this quote online"],
        ["2", "Pay the deposit or the full amount"],
        ["3", "We start work and send you a proof"],
      ],
    },
    qr: { url, caption: accepted ? "Scan to open this job" : "Scan to open and accept this quote" },
    rows: itemRows(q.items || []),
    totals: [
      ...(q.vat
        ? [
            ["Subtotal", q.net ?? q.total],
            ["VAT", q.vat],
          ]
        : []),
      ["Total", q.total, true],
    ],
    notes: q.notes,
    stamp: accepted ? "ACCEPTED" : null,
    thanks: "Thank you for choosing us",
    terms: "This is a price offer, not an invoice. The price holds until the date above.",
  };
};

/** An invoice. `payUrl` (the customer's pay link) goes in the QR code. */
export const invoiceDoc = (inv, settings, { outstanding, payUrl }) => {
  const isVoid = inv.status === "void",
    due = isVoid ? 0 : outstanding,
    banks = due > 0 ? paymentLines(settings, inv.division, inv.number).filter(([k]) => k) : [];
  return {
    division: inv.division,
    title: "Invoice",
    subtitle: isVoid ? "Cancelled. Do not pay." : due > 0 ? `Amount due ${naira(due)}` : "Paid in full. Thank you.",
    lead: isVoid ? ["Cancelled. Do not pay.", ""] : due > 0 ? ["Amount due", naira(due)] : ["Paid in full", ""],
    panel: [
      ["Date", dayOf(inv.createdMs ?? inv.createdAt)],
      ["Due", docDate(inv.dueDate) || "On receipt"],
    ],
    to: { label: "Billed to", lines: customerLines(inv) },
    boxes: [
      ["Invoice number", inv.number],
      ["Job", inv.ref || "–"],
    ],
    side: banks.length ? { label: "Pay into", lines: banks } : null,
    qr: payUrl && due > 0 ? { url: payUrl, caption: "Scan to pay by card, transfer or USSD" } : null,
    rows: itemRows(inv.items || []),
    totals: [
      ...(inv.vat
        ? [
            ["Subtotal", inv.net ?? inv.total],
            [`VAT (${inv.vatRate}%)`, inv.vat],
          ]
        : []),
      ["Total", inv.total],
      ...(inv.paid ? [["Paid", -inv.paid]] : []),
      ...(inv.credited ? [["Credit notes", -inv.credited]] : []),
      ["Amount due", due, true],
    ],
    notes: inv.notes,
    stamp: isVoid ? "VOID" : due > 0 ? null : "PAID",
    thanks: isVoid ? null : "Thank you for your business",
    terms: isVoid
      ? "This invoice was cancelled and nothing is owed on it."
      : "Put the invoice number as your transfer reference. Work is released once the invoice is paid.",
  };
};

/** A receipt for what has been paid on an invoice: one line per payment, and what is still owed. */
export const receiptDoc = (inv, payments, settings, outstanding, check) => {
  const last = payments[payments.length - 1];
  return {
    division: inv.division,
    title: "Receipt",
    subtitle:
      outstanding > 0 ? `Part payment received. ${naira(outstanding)} still to pay.` : "Payment received. Thank you.",
    lead: ["Received", naira(inv.paid)],
    panel: [
      ["Date paid", dayOf(last?.at) || "–"],
      ["Paid by", METHOD[last?.method] || "–"],
    ],
    to: { label: "Received from", lines: customerLines(inv).slice(0, 3) },
    boxes: [
      ["Receipt number", receiptNo(inv.number)],
      ["For invoice", inv.number],
    ],
    card: check?.collect
      ? { label: "Collection code", code: check.collect, note: "Show this when you collect the job." }
      : null,
    qr: check ? { url: check.url, caption: "Scan to check this receipt is genuine" } : null,
    columns: ["Payment", "Reference", "Amount"],
    left: [0, 1],
    rows: payments.map((p) => [
      [METHOD[p.method] || p.method, dayOf(p.at)].filter(Boolean).join(", "),
      p.reference || "–",
      naira(p.amount),
    ]),
    totals: [
      ["Invoice total", inv.total],
      ...(outstanding > 0 ? [["Still to pay", outstanding]] : []),
      ["Received", inv.paid, true],
    ],
    stamp: "RECEIVED",
    thanks: "Thank you for your payment",
    terms: "This confirms only the payments listed here.",
  };
};

/** A credit note: money taken off an invoice (a refund or a cancelled part). */
export const creditDoc = (cn, inv, settings, check) => ({
  division: inv.division,
  title: "Credit note",
  subtitle: `${naira(cn.total)} credited against ${inv.number}`,
  lead: ["Credited", naira(cn.total)],
  panel: [
    ["Date", dayOf(cn.createdAt) || "–"],
    ["Reason", cn.reason || "–"],
  ],
  to: { label: "Issued to", lines: customerLines(inv).slice(0, 3) },
  boxes: [
    ["Credit note number", cn.number],
    ["Against invoice", inv.number],
  ],
  qr: check ? { url: check.url, caption: "Scan to check this credit note is genuine" } : null,
  columns: ["Description", "Amount"],
  rows: [[cn.reason || "Credit", naira(cn.net ?? cn.total)]],
  totals: [...(cn.vat ? [["VAT", cn.vat]] : []), ["Invoice total", inv.total], ["Credit", cn.total, true]],
  notes: "Paid back the way you paid, or kept as credit for your next job.",
  noteTitle: "Refund",
  thanks: "We are sorry for the trouble",
  terms: "This reduces what you owe on the invoice above.",
});
