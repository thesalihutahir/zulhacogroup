// What a customer is reminded about, and when (28 Dec 2026): by notification, never by email. Pure: from records already
// loaded, so the daily job (app/api/cron/reminders) only has to save and send what this returns.
import { outstandingMinor } from "./invoice.js";
import { naira } from "../format.js";

const DAY = 86400000;
/** Days after which each kind of waiting is brought up again. After the last one we stop asking. */
export const STEPS = { quote: [1, 3, 6], pay: [1, 3, 7], proof: [1, 3, 7], ready: [2, 5, 10], owed: [3, 10, 21] };
/** Something left alone this long is for a person to follow up, not for another reminder. */
const TOO_OLD = 30;

const movedTo = (o, to) => (o.history || []).filter((h) => h.to === to).pop()?.at || 0;
const reached = (kind, since, now) => {
  const days = (now - since) / DAY;
  return since > 0 && days < TOO_OLD ? STEPS[kind].filter((s) => days >= s).pop() : undefined;
};

/**
 * quotes: those sent and not answered. orders: those waiting for payment, for a proof answer, for collection, or done
 * with money left. invoices: those still open. Returns [{ id, email, kind, ref, title, body, href }]. `id` is the same
 * every time for the same reminder, so sending it twice is impossible.
 */
export function customerReminders({ quotes = [], orders = [], invoices = [] }, now = Date.now()) {
  const out = [];
  const add = (kind, x, since, title, body, path) => {
    const step = x.customerEmail && reached(kind, since, now);
    if (!step) return;
    out.push({
      id: `${x.id}-${kind}-${since}-${step}`.replace(/\//g, "_"),
      email: String(x.customerEmail).toLowerCase(),
      kind,
      ref: x.ref,
      title,
      body,
      href: path || `/account/jobs/${encodeURIComponent(x.ref)}`,
    });
  };
  const newest = {};
  for (const q of quotes) if (!((newest[q.requestId]?.version || 0) > (q.version || 0))) newest[q.requestId] = q;
  for (const q of Object.values(newest)) {
    if (q.validUntil && q.validUntil < now) continue;
    // sentAt is a Firestore time; validUntil was set at the same moment.
    const since =
      (q.sentAt?.toMillis?.() ?? Date.parse(q.sentAt)) ||
      (q.validUntil && q.validDays ? q.validUntil - q.validDays * DAY : 0);
    const page = `/account/jobs/${encodeURIComponent(q.ref)}/quote`;
    add(
      "quote",
      q,
      since,
      "Your price is waiting for you",
      `${q.ref}: ${naira(q.total)}. Accept it so we can start.`,
      page
    );
  }
  const billOf = {};
  for (const i of invoices) if (outstandingMinor(i) > 0) billOf[i.orderId] = i;
  for (const o of orders) {
    const bill = billOf[o.id],
      left = bill ? naira(outstandingMinor(bill) / 100) : "",
      pay = bill && `/invoice/${encodeURIComponent(bill.number)}/pay`,
      job = o.summary || o.ref;
    if (o.status === "proof_sent")
      add(
        "proof",
        o,
        movedTo(o, "proof_sent"),
        "Your proof is waiting for you",
        `${job}. Check it and approve it, or tell us what to change.`,
        `/account/jobs/${encodeURIComponent(o.ref)}/proof`
      );
    else if (o.status === "ready")
      add(
        "ready",
        o,
        movedTo(o, "ready"),
        "Your job is ready to collect",
        bill ? `${job}. ${left} left to pay.` : `${job}. Show your code at the front desk.`
      );
    else if (o.status === "confirmed" && bill)
      add(
        "pay",
        o,
        bill.createdMs,
        `Pay ${left} to start your job`,
        `${job}. The work begins as soon as it is paid.`,
        pay
      );
    else if (o.status === "completed" && bill)
      add(
        "owed",
        o,
        o.closedAt || movedTo(o, "completed"),
        `${left} left to pay`,
        `${job}. This job is finished. Please pay the rest.`,
        pay
      );
  }
  return out;
}
