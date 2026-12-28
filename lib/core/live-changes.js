// Which database writes open pages should hear about (used by lib/live.js). Anything not listed (counters, rate
// limits, activity log, saved keys) says nothing.
const STAFF = new Set(
  `requests orders quotes invoices payments refunds creditNotes files leads customers inbox tasks
   expenses bills purchases stock cashCounts cashMoves moneyIssues bankLines donations payrollRuns payrollTransfers
   leave applications testimonials privacyRequests priceItems staff settings mailboxes`.split(/\s+/)
);
const CUSTOMER = new Set(["requests", "orders", "quotes", "invoices", "payments", "files"]);

const text = (fields, k) => fields?.[k]?.stringValue || null;

/** writes: Firestore REST writes ({ update: { name, fields } } or { delete: name }).
 *  Returns [{ what, path, requestId, email, uid, customer, internal, chat, gone }]. */
export function changesFrom(writes) {
  const out = [];
  for (const w of writes || []) {
    const name = w.update?.name || w.delete || "",
      path = name.split("/documents/")[1] || "",
      [top, id, sub] = path.split("/"),
      f = w.update?.fields;
    if (!STAFF.has(top) || !id) continue;
    const message = top === "requests" && sub === "messages",
      internal = text(f, "visibility") === "internal",
      requestId = top === "requests" ? id : text(f, "requestId"),
      // "Sign out on all devices": that customer's other open pages must hear it. Their record is named by email.
      signedOut = top === "customers" && !!f?.sessionsValidFrom;
    out.push({
      what: message ? "messages" : top,
      path: `${top}/${id}`,
      requestId,
      email: signedOut ? id : text(f, "customerEmail"),
      uid: text(f, "uid"),
      customer: signedOut || (CUSTOMER.has(top) && !internal),
      internal,
      chat: message || top === "files" ? requestId : null,
      gone: !!w.delete,
    });
  }
  return out;
}
