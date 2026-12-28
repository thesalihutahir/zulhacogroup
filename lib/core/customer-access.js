// Who may do what on a customer request. Accounts are required for anything that creates a record or commits the
// customer (requesting a quote, accepting a quote = placing an order, approving a proof), so every record belongs
// to a verified account. Requests staff record for walk-in, phone or WhatsApp customers are the exception: the
// customer may have no account, so staff act for them and the secure tracking link still works.

export const COMMITTING = new Set(["accept_quote", "reject_quote", "approve_proof", "request_changes", "pay_in_full", "pay_balance", "confirm_received"]);
export const isAssisted = (request) => !!(request?.assisted || request?.createdByStaff);

/** Is the signed-in customer the owner of this request? */
export const ownsRequest = (request, sessionEmail) =>
  !!(
    sessionEmail &&
    request?.customerEmail &&
    String(sessionEmail).toLowerCase() === String(request.customerEmail).toLowerCase()
  );

/**
 * May the person act on this request?
 * keyOk: the secure tracking link matched. sessionEmail: signed-in customer's email or null.
 * Returns { ok, needsLogin, reason }.
 */
export function mayAct({ request, action, keyOk, sessionEmail }) {
  const owner = ownsRequest(request, sessionEmail);
  if (!owner && !keyOk) return { ok: false, needsLogin: true, reason: "Not authorised" };
  if (COMMITTING.has(action) && !owner && !isAssisted(request))
    return {
      ok: false,
      needsLogin: true,
      reason: "Please sign in to your account to respond. It keeps a record of what you approved.",
    };
  return { ok: true };
}
