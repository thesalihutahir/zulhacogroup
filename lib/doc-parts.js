import site from "./site.json";
import { naira } from "./format";

export const fromLines = (s) =>
  [
    site.company.legal,
    `${site.company.rc} · Private company limited by shares`,
    s.address,
    [...(s.phones || [])].join(" · "),
    s.email,
    ...(s.vatNumber ? [`VAT no. ${s.vatNumber}`] : []),
  ].filter(Boolean);
export const bankFooter = (s) =>
  s.bankDetails?.length
    ? [
        "Pay by bank transfer to:",
        ...s.bankDetails.map((b) => `${b.bank}, ${b.accountName}, ${b.accountNumber}`),
        "Please use the invoice number as your payment reference.",
      ].join("\n")
    : "";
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
  footerLabel: "Thank you",
  footer: "This receipt confirms the payments listed above. Keep it for your records.",
});
