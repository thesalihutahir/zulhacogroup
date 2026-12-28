// Which ways of paying a customer sees (pure, testable).
const DEFAULTS = { transfer: true, ussd: true, card: true };

/** The customer's own account number: only for invoices, only when switched on in Settings. Off while each division has
 *  its own Paystack subaccount, because one number per customer cannot say which division it pays. */
export const ownAccountOn = (settings, kind = "invoice") =>
  kind === "invoice" && !!settings?.payments?.methods?.account && !settings.payments.useSubaccounts;

/** What Paystack's own window offers. Its transfer costs up to ₦2,000, so it is left out when the cheaper number is on. */
export function windowMethods(settings, kind = "invoice") {
  const { account, ...m } = { ...DEFAULTS, ...(settings?.payments?.methods || {}) };
  return ownAccountOn(settings, kind) ? { ...m, transfer: false } : m;
}
