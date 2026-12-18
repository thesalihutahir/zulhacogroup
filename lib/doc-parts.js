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
