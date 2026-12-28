// A customer's own account number (Paystack calls it a dedicated virtual account): pure rules, testable. Kobo throughout.

/** Paystack wants a first and a last name. Someone who gave one name gets "Customer" as the second. */
export function splitName(name) {
  const w = String(name || "")
    .replace(/[^\p{L}\p{M}\s'.-]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return { first: (w[0] || "Zulhaco").slice(0, 50), last: (w.slice(1).join(" ") || "Customer").slice(0, 50) };
}

/** A Nigerian number as +234..., or "" when it is not one. */
export function ngPhone(v) {
  const d = String(v || "").replace(/\D/g, "");
  const m = /^(?:234|0)?0?([789]\d{9})$/.exec(d);
  return m ? `+234${m[1]}` : "";
}

/** The account number a transfer arrived in, or "" when it was not a transfer to a customer's own number. */
export const receivingAccount = (d) =>
  d?.channel === "dedicated_nuban"
    ? String(d.authorization?.receiver_bank_account_number || d.metadata?.receiver_account_number || "")
    : "";

/**
 * Which invoice does this transfer pay? The customer types the amount, so it can be anything.
 * `open`: [{ id, owed }], the customer's unpaid invoices; `wants`: the invoice they last asked to pay.
 * Returns { id, part, extra }: `extra` is what they sent beyond the bill. { id: null, why } when a person must decide.
 */
export function matchInvoice(amount, open, wants = null) {
  const wanted = open.find((i) => i.id === wants),
    exact = open.filter((i) => i.owed === amount);
  if (wanted?.owed === amount) return { id: wanted.id, part: false };
  if (exact.length === 1) return { id: exact[0].id, part: false };
  const one = wanted || (open.length === 1 ? open[0] : null);
  if (!one) return { id: null, why: open.length ? "several" : "none" };
  return amount < one.owed ? { id: one.id, part: true } : { id: one.id, part: false, extra: amount - one.owed };
}
