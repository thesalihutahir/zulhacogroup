// What a Paystack charge means for our books (pure, testable). All amounts in kobo.
// Paystack has a setting for who pays its fee. When the customer pays it, Paystack adds the fee on top: `amount` is
// what the customer was charged and `requested_amount` is what we asked for. When we pay it, the two are the same.
// The fee is a round number of kobo, so the added part can differ from `fees` by a kobo or two.
const ROUNDING = 5;

// A transfer to a customer's own account number is different: they typed the amount, the fee always comes out of our
// money, and Paystack still reports `requested_amount` as the amount less its fee (seen in test, 28 Dec 2026).

/** The amount we asked Paystack for: what the customer has paid us. */
export const askedFor = (data) =>
  (data?.channel !== "dedicated_nuban" && Number(data?.requested_amount)) || Number(data?.amount) || 0;

/** The part of Paystack's fee that comes out of our money: nothing when the customer paid it on top. */
export function ourFee(data) {
  const left = (Number(data?.fees) || 0) - Math.max(0, (Number(data?.amount) || 0) - askedFor(data));
  return left > ROUNDING ? left : 0;
}

/** Did this charge pay exactly `expected`? True too when Paystack only added its own fee on top. */
export function paidInFull(expected, data) {
  const amount = Number(data?.amount),
    want = Number(expected);
  if (data?.currency && data.currency !== "NGN") return false;
  if (!(want > 0) || !(amount >= want)) return false;
  if (amount === want) return true;
  return askedFor(data) === want && amount - want <= (Number(data?.fees) || 0) + ROUNDING;
}
