// Turns an activity-log entry ({ actor, action, ref, detail }) into one plain sentence, e.g.
// "Amina Bello assigned "Print 500 flyers" to Ibrahim Abubakar". Older entries that saved fewer details
// still read as sentences, only less specific. Unknown actions fall back to a readable version of their name.
import { naira as money } from "../format.js";
import { REQUEST_STATUS, ORDER_STATUS, APP_STAGES } from "../constants.js";

const MONEY = ["amount", "total", "value"];
/** One saved detail of an entry as people read it: amounts as money, yes and no in words. */
export const detailText = (k, v) =>
  v === null || v === undefined || v === ""
    ? null
    : typeof v === "boolean"
      ? v
        ? "Yes"
        : "No"
      : typeof v === "number" && MONEY.includes(k)
        ? money(v)
        : Array.isArray(v)
          ? v.join(", ")
          : typeof v === "object"
            ? JSON.stringify(v)
            : String(v);
const q = (s) => (s ? `“${s}”` : "");
const CONTENT = {
  services: "service",
  portfolio: "piece of work",
  posts: "article",
  faqs: "FAQ",
  testimonials: "testimonial",
};

/** The actor's display name. */
export function actorName(a) {
  if (!a?.actor || a.actor.system) return "The system";
  return a.actor.name || a.actor.email || "Someone";
}

// Each entry: (ref label, detail, ref) => the words after the actor's name.
const T = {
  "request.created": (r) => [null, `A customer sent a new request ${r}`],
  "request.created_by_staff": (r, d) => `recorded a new ${d.source ? `${d.source} ` : ""}request ${r}`,
  "request.assign": (r, d) => `assigned request ${r} to ${d.to || "a colleague"}`,
  "request.status": (r, d) => `moved request ${r} to ${REQUEST_STATUS[d.to] || d.to}`,
  "request.message": (r) => `messaged the customer on ${r}`,
  "request.note": (r) => `added an internal note on ${r}`,
  "quote.save": (r, d) => `saved a draft quote of ${money(d.total)} for ${r}`,
  "quote.submit": (r, d) => `sent a ${money(d.total)} quote for ${r} for approval`,
  "quote.approve_partial": (r, d) => `gave the first approval to the ${money(d.total)} quote for ${r}`,
  "quote.approve_send": (r, d) => `approved and sent the ${money(d.total)} quote for ${r}`,
  "quote.decline_price": (r, d) => `did not approve the price cut on the ${money(d.total)} quote for ${r}`,
  "quote.mark_accepted": (r) => `marked the quote for ${r} as accepted by the customer`,
  "order.create": (r, d) => `turned ${r} into an order worth ${money(d.total)}`,
  "order.status": (r, d) => `moved order ${r} to ${ORDER_STATUS[d.to] || d.to || "a new stage"}`,
  "order.details": (r) => `updated the delivery details of order ${r}`,
  "invoice.issue": (r, d) =>
    `issued a ${money(d.total)} ${d.kind && d.kind !== "custom" ? `${d.kind} ` : ""}invoice for ${r}`,
  "invoice.void": (r) => `voided invoice ${r}`,
  "invoice.credit": (r, d) => `issued a ${money(d.total)} credit note ${r}`,
  "payment.record": (r, d) => `recorded a ${money(d.amount)} payment on ${r}`,
  "cash.count": (r, d) =>
    `counted the cash box: ${money(d.counted)}${d.diff ? `, ${money(Math.abs(d.diff))} ${d.diff < 0 ? "short" : "over"}` : ""}`,
  "cash.sorted": () => "sorted out a cash count that did not match",
  "payment.resolve": (r) => `resolved online payment ${r}`,
  "payment.refund": (r, d) =>
    `approved a ${money(d.amount)} refund on ${r}${d.status === "failed" ? ", but Paystack refused it" : d.reason ? ` (${d.reason})` : ""}`,
  "payment.refund_alone": (r, d) =>
    d.status === "failed"
      ? `tried to refund ${money(d.amount)} on ${r}, but Paystack refused it`
      : `refunded ${money(d.amount)} on ${r} without a second person${d.reason ? ` (${d.reason})` : ""}`,
  "payment.refund_ask": (r, d) => `asked for a ${money(d.amount)} refund on ${r}${d.reason ? ` (${d.reason})` : ""}`,
  "payment.refund_decline": (r, d) => `declined a ${money(d.amount)} refund on ${r}`,
  "money.issue_post": () => "posted a missing money entry to the books",
  "money.issue_close": (r, d) => `closed a money problem${d.note ? ` (${d.note})` : ""}`,
  "settlement.confirm": (r, d) => `confirmed a ${money(d.amount)} Paystack settlement`,
  "mail.send": (r, d) => `sent an email from ${r} to ${d.to}${d.more ? ` and ${d.more} more` : ""}`,
  "mail.claim": () => "connected their own company email",
  "mail.bin": (r) => `moved an email of ${r} to the bin`,
  "mail.spam": (r) => `moved an email of ${r} to spam`,
  "mail.block": (r) => `blocked a sender on ${r}`,
  "task.create": (r, d) => (d.to ? `assigned ${r || "a task"} to ${d.to}` : `created the task ${r}`),
  "task.update": (r, d) => (d.reassigned && d.to ? `reassigned ${r || "a task"} to ${d.to}` : `updated the task ${r}`),
  "task.progress": (r, d) =>
    d.status === "done"
      ? `completed the task ${r}`
      : d.status === "doing"
        ? `started the task ${r}`
        : `updated progress on the task ${r}`,
  "task.delete": (r) => `deleted the task ${r}`,
  "leave.request": (r, d) => `requested ${d.days ? `${d.days} day(s) of ` : ""}${r || "leave"}`,
  "leave.approved": (r) => `approved ${r ? `${r}’s` : "a"} leave request`,
  "leave.rejected": (r) => `declined ${r ? `${r}’s` : "a"} leave request`,
  "leave.cancel": () => "cancelled their leave request",
  "expense.submit": (r, d) => `submitted a ${money(d.amount)} expense${r ? ` for ${r}` : ""}`,
  "expense.approved": (r, d) => `approved a ${money(d.amount)} expense${r ? ` for ${r}` : ""}`,
  "expense.rejected": (r, d) => `declined a ${money(d.amount)} expense${r ? ` for ${r}` : ""}`,
  "expense.paid": (r, d) => `paid a ${money(d.amount)} expense${r ? ` for ${r}` : ""}`,
  "expense.withdraw": () => "withdrew an expense claim",
  "transfer.prepare": (r, d) => `asked to send ${money(d.amount)} to ${r || "someone"}`,
  "transfer.send_alone": (r, d) =>
    d.status === "failed"
      ? `tried to send ${money(d.amount)} to ${r || "someone"}, but Paystack refused it`
      : `sent ${money(d.amount)} to ${r || "someone"} without a second person`,
  "transfer.trust_phone": () => "set up their fingerprint for sending money",
  "transfer.approve": (r, d) => `approved sending ${money(d.amount)} to ${r || "someone"}`,
  "transfer.decline": (r, d) => `refused sending ${money(d.amount)} to ${r || "someone"}`,
  "transfer.withdraw": (r, d) => `withdrew a ${money(d.amount)} transfer to ${r || "someone"}`,
  "user.create": (r) => `added the staff account ${r}`,
  "user.update": (r) => `updated the staff account ${r}`,
  "user.blocked_protected": () => "tried to change the protected Super Admin account (blocked)",
  "role.create": (r) => `created the role ${r}`,
  "role.update": (r) => `changed the role ${r}`,
  "role.delete": (r) => `deleted the role ${r}`,
  "site.picture": () => "changed a picture on the website’s home page",
  "settings.update": () => "changed the company settings",
  "content.create": (r, d, ref) => `added the ${CONTENT[ref?.type] || "page"} ${r}${d.published ? "" : " as a draft"}`,
  "content.update": (r, d, ref) => `edited the ${CONTENT[ref?.type] || "page"} ${r}`,
  "content.publish": (r, d, ref) =>
    `${d.published ? "put" : "took"} the ${CONTENT[ref?.type] || "page"} ${r} ${d.published ? "on" : "off"} the website`,
  "content.delete": (r, d, ref) => `deleted a ${CONTENT[ref?.type] || "page"}`,
  "pricing.save": (r) => `set the price list entry for ${r || "a product"}`,
  "pricing.delete": (r) => `removed ${r || "a product"} from the price list`,
  "pricing.rules": () => "changed the pricing rules",
  "books.close": (r) => `prepared the monthly books for ${r || "the month"}`,
  "register.create": (r) => `added ${r || "an entry"} to the company registers`,
  "register.update": (r) => `changed ${r || "an entry"} in the company registers`,
  "register.delete": (r) => `deleted ${r || "an entry"} from the company registers`,
  "register.attach": (r) => `attached a document to ${r || "a register"}`,
  "asset.create": (r, d) => `added ${r || "an asset"} worth ${money(d.amount)} to the asset register`,
  "asset.update": (r) => `updated the details of ${r || "an asset"}`,
  "asset.dispose": (r, d) =>
    d.amount ? `recorded the sale of ${r} for ${money(d.amount)}` : `wrote off ${r || "an asset"}`,
  "asset.remove": (r) => `removed ${r || "an asset"} entered by mistake`,
  "loan.create": (r, d) => `recorded financing from ${r || "a lender"} of ${money(d.amount)}`,
  "loan.pay": (r, d) => `paid an instalment of ${money(d.amount)} to ${r || "a lender"}`,
  "bill.create": (r, d) => `recorded a ${money(d.amount)} bill from ${r || "a supplier"}`,
  "bill.pay": (r, d) => `paid ${money(d.amount)} to ${r || "a supplier"}`,
  "bill.void": (r) => `cancelled a bill from ${r || "a supplier"}`,
  "owner.record": (r, d) => `recorded ${money(d.amount)} of owners' money for ${r || "an owner"}`,
  "cash.move": (r, d) =>
    `moved ${money(d.amount)} between ${d.from === "transfer" ? "bank" : d.from} and ${d.to === "transfer" ? "bank" : d.to}`,
  "cash.petty": (r, d) => `spent ${money(d.amount)} from petty cash on ${r || "a small cost"}`,
  "stock.count": (r, d) => `recorded a stock count for ${r || "today"} (${d.items || 0} items)`,
  "bank.import": (r, d) => `imported a ${r || "bank"} statement (${d.added || 0} new lines)`,
  "bank.link": () => "matched a bank payment with our books",
  "bank.unlink": () => "undid a bank match",
  "bank.post": (r, d) => `recorded a bank line of ${money(Math.abs(d.amount))}`,
  "record.attach": (r) => `attached a document to a ${r || "company"} record`,
  "testdata.seed": () => "added the test logins and test data",
  "testdata.clear": () => "cleared all test data",
  "testdata.golive": () => "cleared all test data and switched the site to live",
  "system.fresh": () => "deleted every record for the real start",
  "testimonial.approve": () => "approved a testimonial",
  "testimonial.reject": () => "rejected a testimonial",
  "testimonial.delete": () => "deleted a testimonial",
  "job.create": (r) => `posted the job ${r}`,
  "job.update": (r) => `edited the job ${r}`,
  "job.delete": () => "removed a job opening",
  "application.stage": (r, d) => `moved ${r || "an applicant"} to ${APP_STAGES[d.to] || d.to}`,
  "application.note": () => "added a note on an application",
  "application.delete": () => "deleted an application",
  "hr.profile.update": () => "updated a staff HR profile",
  "payroll.create": (r, d) => `started a payroll run for ${d.staff || "the"} staff`,
  "payroll.adjust": () => "adjusted a payroll line",
  "payroll.submit": () => "sent a payroll run for approval",
  "payroll.approve_partial": () => "gave the first approval to a payroll run",
  "payroll.approve": () => "approved a payroll run",
  "payroll.return": () => "sent a payroll run back to be changed",
  "payroll.cancel": () => "cancelled a payroll run",
  "payroll.disburse": (r, d) =>
    d.method === "paystack" ? "paid staff salaries through Paystack" : "marked salaries as paid by bank",
  "payroll.markPaid": () => "marked a salary as paid",
  "payroll.csv": () => "downloaded a payroll bank file",
  "payroll.config": () => "changed the payroll rules",
  "payroll.profile": (r, d) =>
    d.bankChanged ? "changed a staff member’s salary bank account" : "updated a payroll profile",
  "targets.set": () => "set monthly targets",
  "budget.set": () => "set a monthly budget",
  "journal.manual": () => "posted a manual journal entry",
  "journal.reverse": () => "reversed a journal entry",
  "ledger.lock": (r, d) =>
    d.through && d.through !== "open" ? `closed the books through ${d.through}` : "reopened the books",
  "stock.create": () => "added a stock item",
  "stock.update": () => "edited a stock item",
  "stock.move": (r, d) =>
    `recorded stock ${d.type === "out" ? "used" : d.type === "in" ? "received" : "adjusted"}: ${d.qty ?? ""} ${r}`.trim(),
  "stock.delete": () => "deleted a stock item",
  "supplier.create": () => "added a supplier",
  "supplier.update": () => "edited a supplier",
  "purchase.create": (r, d) => `raised purchase order ${r} for ${money(d.total)}`,
  "purchase.approved": (r) => `approved purchase order ${r}`,
  "purchase.rejected": (r) => `declined purchase order ${r}`,
  "purchase.receive": (r) => `received the goods on purchase order ${r}`,
  "purchase.ordered": (r) => `placed purchase order ${r} with the supplier`,
  "purchase.cancel": (r) => `cancelled purchase order ${r}`,
  "lead.dismissed": () => "dismissed a call-back request",
  "file.attach": (r) => `attached a file to ${r}`,
  "broadcast.save": () => "saved a broadcast message",
  "broadcast.send": () => "sent a broadcast message",
  "broadcast.delete": () => "deleted a broadcast message",
  "campaign.create": (r, d, ref) => `created the campaign ${ref?.id || ""}`.trim(),
  "campaign.update": (r, d, ref) => `edited the campaign ${ref?.id || ""}`.trim(),
  "campaign.delete": () => "deleted a campaign",
  "report.submit": () => "submitted a monthly report",
  "report.save": () => "saved a monthly report draft",
  "report.review": () => "reviewed a monthly report",
  "resolution.create": (r) => `drafted resolution ${r}`,
  "resolution.update": (r) => `updated resolution ${r}`,
  "resolution.delete": () => "deleted a draft resolution",
  "filing.create": () => "added a statutory filing",
  "filing.update": () => "edited a statutory filing",
  "filing.filed": () => "marked a statutory filing as filed",
  "filing.delete": () => "deleted a statutory filing",
  "companydoc.create": () => "added a company document",
  "companydoc.update": () => "edited a company document",
  "companydoc.attach": () => "attached a file to a company document",
  "companydoc.delete": () => "deleted a company document",
  "privacy.export": (r, d, ref) => `exported the data of ${ref?.id || "a customer"}`,
  "privacy.erase": (r, d, ref) => `erased the data of ${ref?.id || "a customer"} on request`,
  "privacy.dismiss": () => "closed a privacy request",
  "mfa.enabled": () => "turned on two-factor sign-in",
  "mfa.disabled": () => "turned off two-factor sign-in",
  "mfa.recovery_regenerated": () => "made new two-factor recovery codes",
  "mfa.recovery_used": () => "signed in with a recovery code",
  "mfa.passed": () => "signed in with two-factor",
  "mfa.failed": () => "entered a wrong two-factor code",
  "mfa.locked": () => "was locked out after too many wrong two-factor codes",
  "session.revoke_all": () => "signed out on all devices",
};

/** One plain-English sentence for an activity entry. */
export function describeActivity(a = {}) {
  const who = actorName(a),
    ref = a.ref || {},
    d = a.detail && typeof a.detail === "object" ? a.detail : {};
  const label = ref.ref || (ref.label ? q(ref.label) : "");
  const fn = T[a.action];
  if (fn) {
    const out = fn(label, d, ref);
    if (Array.isArray(out)) return out[1].replace(/\s+/g, " ").trim(); // sentence with its own subject
    return `${who} ${out}`.replace(/\s+/g, " ").trim();
  }
  const words = String(a.action || "did something")
    .replace(/[._]/g, " ")
    .toLowerCase();
  return `${who}: ${words}${label ? ` (${label})` : ""}`;
}

/** Where an entry's record lives in the admin, when there is a page for it. */
export function activityHref(a = {}) {
  const id = a.ref?.id,
    kind = String(a.action || "").split(".")[0];
  if (!id) return kind === "task" ? "/admin/tasks" : null;
  if (kind === "request") return `/admin/jobs/${id}`;
  if (kind === "order") return `/admin/orders/${id}`;
  if (kind === "invoice") return `/admin/finance/invoices/${id}`;
  if (kind === "task") return "/admin/tasks";
  return null;
}

/** A plain object for the activity list (client component): sentence, who, when, and the raw details. */
export function activityRow(a = {}) {
  const at = typeof a.at === "number" ? a.at : a.at?.toMillis?.() || (a.at ? Date.parse(a.at) : null);
  return {
    id: a.id,
    text: describeActivity(a),
    at: at || null,
    actor: actorName(a) + (a.actor?.email && a.actor?.name ? ` (${a.actor.email})` : ""),
    action: a.action || "",
    ref: a.ref ? { ref: a.ref.ref || null, label: a.ref.label || null, id: a.ref.id || null } : null,
    detail: a.detail && typeof a.detail === "object" ? JSON.parse(JSON.stringify(a.detail)) : {},
    href: activityHref(a),
  };
}
