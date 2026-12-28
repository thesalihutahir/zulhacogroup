// Which ways of paying a customer sees (pure, testable).
const DEFAULTS = { transfer: true, ussd: true, card: true, bank: false, googlePay: false };
// Our switches in the names Paystack's window uses. OPay is one of the banks under its "bank" option.
const CHANNEL = { card: "card", googlePay: "google_pay", bank: "bank", transfer: "bank_transfer", ussd: "ussd" };
const NAME = { card: "card", googlePay: "Google Pay", bank: "OPay", transfer: "transfer", ussd: "USSD" };

/** The customer's own account number: only for invoices, only when switched on in Settings. Off while each division has
 *  its own Paystack subaccount, because one number per customer cannot say which division it pays. */
export const ownAccountOn = (settings, kind = "invoice") =>
  kind === "invoice" && !!settings?.payments?.methods?.account && !settings.payments.useSubaccounts;

/** What Paystack's own window offers. Its transfer costs up to ₦2,000, so it is left out when the cheaper number is on. */
export function windowMethods(settings, kind = "invoice") {
  const { account, ...m } = { ...DEFAULTS, ...(settings?.payments?.methods || {}) };
  if (ownAccountOn(settings, kind)) m.transfer = false;
  if (!m.card) m.googlePay = false; // Google Pay charges a card: Paystack refuses it when cards are off
  return m;
}
const on = (methods) => Object.keys(CHANNEL).filter((m) => methods[m]);
export const channelsFor = (methods) => on(methods).map((m) => CHANNEL[m]);

/** "Card, Google Pay or USSD": what the window offers, as one line. */
export function windowLabel(methods) {
  const n = on(methods).map((m) => NAME[m]);
  const s = n.length > 1 ? `${n.slice(0, -1).join(", ")} or ${n.at(-1)}` : n[0] || "";
  return s && s[0].toUpperCase() + s.slice(1);
}
