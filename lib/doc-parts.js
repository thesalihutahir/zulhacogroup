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
/** Email and phone for a document's "Questions?" column. */
export const contactLines = (s) => [
  ["Email", s.email || site.company.email],
  ["Phone", [...(s.phones?.length ? s.phones : site.company.phones)].join(", ")],
];
/** Company lines without the phone and email, which sit in the footer's Questions column. */
export const fromLines = (s) =>
  [
    site.company.legal,
    `${site.company.rc} · Private company limited by shares`,
    s.address || site.company.address,
    ...(s.vatNumber ? [`VAT no. ${s.vatNumber}`] : []),
  ].filter(Boolean);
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
  pos: "POS",
  jaiz: "Bank transfer",
};
const payDate = (p) => {
  const ms = p.at?.toMillis ? p.at.toMillis() : p.at?._seconds ? p.at._seconds * 1000 : Number(p.at) || null;
  return ms ? new Date(ms + 3600000).toISOString().slice(0, 10) : "";
};
/** A receipt for what has been paid on an invoice: one line per payment, and what is still owed. */
export const receiptDoc = (inv, payments, settings, outstanding) => ({
  division: inv.division,
  title: "Receipt",
  number: `${inv.number} · paid`,
  from: fromLines(settings),
  to: {
    label: "Received from",
    lines: [inv.customer?.name, inv.customer?.organisation, inv.customer?.phone, inv.customerEmail].filter(Boolean),
  },
  meta: [
    ["Invoice", inv.number],
    ["Order", inv.ref],
    ["Invoice total", naira(inv.total)],
    ["Status", outstanding > 0 ? "Part paid" : "Paid in full"],
  ],
  columns: ["Date", "Method", "Reference", "Amount"],
  rows: payments.map((p) => [
    docDate(payDate(p)) || "–",
    METHOD[p.method] || p.method,
    p.reference || "–",
    naira(p.amount),
  ]),
  totals: [["Total received", inv.paid, true], ...(outstanding > 0 ? [["Still to pay", outstanding]] : [])],
  date: docDate(payDate(payments[payments.length - 1] || {})),
  contact: contactLines(settings),
  terms: "This receipt confirms the payments listed above. Keep it for your records.",
  thanks: "Thank you for your payment",
});
