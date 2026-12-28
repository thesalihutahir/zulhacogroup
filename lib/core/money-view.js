// Money rows as people read them (approved 27 Dec 2026), for the website and the app. Pure: no database, no Paystack calls.
import { fmtWhen, naira } from "../format.js";
import { CASH_ACCOUNTS } from "./finance-overview.js";
import { fromMinor } from "./ledger.js";
import { askedFor } from "./paystack-amount.js";

export const PLACE_NAME = { 1000: "Moniepoint", 1010: "Jaiz Bank", 1020: "Paystack", 1050: "Cash box" };
const up = (s) => String(s || "").replace(/^[a-z]/, (x) => x.toUpperCase());
const at = (v) => (v?.toMillis ? v.toMillis() : typeof v === "number" ? v : Date.parse(v) || 0);
export const whenOf = (v) => up(fmtWhen(at(v)));

const TIDY = {
  expense: (m) => m.replace(/^Expense: /, ""),
  petty: (m) => m.replace(/^Petty cash: /, ""),
  settlement: () => "Paystack payout",
  paystack_fee: () => "Paystack fee",
};
/** One journal as money in, money out or money moved between our own accounts. null when it never touched money.
 *  `account`: only what it did to that one account. */
export function moneyRow(j, account = null) {
  const cash = (j.lines || []).filter((l) => CASH_ACCOUNTS.includes(l.account)),
    mine = account ? cash.filter((l) => l.account === account) : cash;
  if (!mine.length) return null;
  const sum = (ls) => ls.reduce((t, l) => t + (l.debit || 0) - (l.credit || 0), 0),
    net = sum(mine),
    source = j.source || {},
    moved = !sum(cash);
  if (!net && account) return null;
  const out = cash.find((l) => (l.credit || 0) > 0),
    into = cash.find((l) => (l.debit || 0) > 0);
  if (!net && !(out && into && out.account !== into.account)) return null;
  const main = mine.reduce((a, b) => ((b.debit || 0) + (b.credit || 0) > (a.debit || 0) + (a.credit || 0) ? b : a));
  const undone = j.reversed || source.type === "reversal",
    kobo = net || mine.reduce((t, l) => t + (l.debit || 0), 0);
  const memo = String(j.memo || ""),
    name = source.name || TIDY[source.type]?.(memo) || memo || "No description",
    place = moved ? `${PLACE_NAME[out?.account]} to ${PLACE_NAME[into?.account]}` : PLACE_NAME[main.account];
  const status = undone
    ? "Corrected"
    : moved
      ? "Moved"
      : source.type === "refund"
        ? "Refunded"
        : net > 0
          ? "Received"
          : "Paid";
  return {
    id: j.id,
    kind: moved ? "move" : net > 0 ? "in" : "out",
    icon: undone || (moved && !account) ? "refresh" : net > 0 ? "arrow-in" : "arrow-out",
    name,
    account: place,
    ref:
      source.type === "payment" || source.type === "bill-pay" || ["refund", "transfer"].includes(source.type)
        ? source.ref || ""
        : "",
    amount: fromMinor(kobo),
    text: `${moved && !account ? "" : net > 0 ? "+" : "−"}${naira(fromMinor(Math.abs(kobo)))}`,
    status,
    tone: undone || moved || status === "Refunded" ? "info" : "success",
    ms: at(j.date),
    when: whenOf(j.date),
    source,
  };
}

/** Money sent out that the bank has not confirmed yet, as a row among the transactions. */
export const movingRow = (t) => ({
  id: t.id,
  kind: "out",
  icon: "arrow-out",
  name: t.to.accountName,
  account: PLACE_NAME[1020],
  ref: t.number,
  amount: -t.amountKobo / 100,
  text: `−${naira(t.amountKobo / 100)}`,
  status: "Being sent",
  tone: "warning",
  ms: t.sentMs,
  when: whenOf(t.sentMs),
  source: { type: "transfer", id: t.id, ref: t.number },
});

/** Rows under day headings, newest first: [{ day: "Today", rows }]. */
export function byDay(rows) {
  const days = [];
  for (const r of rows) {
    const day = r.when.split(",")[0];
    if (days[days.length - 1]?.day !== day) days.push({ day, rows: [] });
    days[days.length - 1].rows.push(r);
  }
  return days;
}

/** Rows of one kind (in, out, move, or "" for all) that match what was typed: a name, a reference, or an amount. */
export function findRows(rows, { kind = "", q = "" } = {}) {
  const t = q.trim().toLowerCase(),
    digits = /^[₦\d,.\s]+$/.test(t) ? t.replace(/[^\d.]/g, "") : "";
  return rows.filter(
    (r) =>
      (!kind || r.kind === kind) &&
      (!t ||
        `${r.name} ${r.account} ${r.ref}`.toLowerCase().includes(t) ||
        (!!digits && String(Math.abs(r.amount)).startsWith(digits)))
  );
}

const HOW = {
  card: "Card",
  online: "Paystack",
  transfer: "Bank transfer",
  bank_transfer: "Bank transfer",
  bank: "Bank",
  account: "Own account number",
  dedicated_nuban: "Own account number",
  ussd: "USSD",
  saved: "Saved card",
};
export const howOf = (x) => HOW[x] || up(String(x || "online").replace(/_/g, " "));

const IN = {
  success: ["Successful", "success"],
  pending: ["Waiting", "warning"],
  failed: ["Failed", "danger"],
  abandoned: ["Not finished", "neutral"],
  amount_mismatch: ["Wrong amount", "danger"],
  needs_review: ["Look into it", "danger"],
  resolved: ["Sorted", "info"],
  reversed: ["Refunded", "info"], // Paystack's word
};
const REFUND = {
  awaiting_approval: ["Needs approval", "warning"],
  sending: ["No answer yet", "warning"],
  unconfirmed: ["No answer yet", "warning"],
  pending: ["Being sent", "warning"],
  processed: ["Refunded", "info"],
  failed: ["Failed", "danger"],
  declined: ["Declined", "neutral"],
};
// Paystack's words for money sent out. Only "success" means the person has it.
const OUT = {
  success: ["Received", "success"],
  failed: ["Failed", "danger"],
  reversed: ["Came back", "danger"],
  abandoned: ["Not sent", "neutral"],
  blocked: ["Blocked", "danger"],
  rejected: ["Refused", "danger"],
};
const BANK = { success: ["Paid", "success"], failed: ["Failed", "danger"] };

const personOf = (c) => [c?.first_name, c?.last_name].filter(Boolean).join(" ").trim();
const n = (kobo) => naira((Number(kobo) || 0) / 100);

/** A payment made on the website. `a`: our own record; `t`: what Paystack says now, when it answered. */
export function paymentRow(a, t = null, { canRefund = false, canResolve = false } = {}) {
  const ref = a?.reference || t?.reference,
    paid = t?.status === "success",
    unbooked = !!a && paid && ["pending", "failed", "abandoned"].includes(a.status),
    // Our record of a payment stays "success" after a refund, so Paystack's word is used for that.
    back = /^revers/i.test(t?.status) && (!a || a.status === "success"),
    st = a && !back ? a.status : t?.status;
  const [status, tone] = unbooked
    ? ["Not in our books yet", "warning"]
    : IN[st] || (back ? ["Being refunded", "warning"] : ["Waiting", "warning"]);
  const kobo = a?.amountKobo ?? askedFor(t), // `amount` can include a fee the customer covered
    fee = a?.feesKobo || t?.fees || 0,
    how = howOf(t?.channel || a?.channel || a?.method),
    ms = a?.createdMs || at(t?.paid_at || t?.created_at);
  const why = a?.error || (st === "failed" ? t?.gateway_response : "") || "";
  const actions = [];
  if (a && (unbooked || ["pending", "amount_mismatch"].includes(a.status)))
    actions.push({ label: "Check again", main: true, body: { action: "check", reference: ref } });
  if (["needs_review", "amount_mismatch"].includes(a?.status) && canResolve)
    actions.push({
      label: "Mark as sorted",
      main: a.status === "needs_review",
      body: { action: "resolve", reference: ref },
      ask: { key: "note", title: "What was done?", label: "What was done" },
    });
  if (a?.status === "success" && a.kind === "invoice" && canRefund)
    actions.push({ label: "Refund", href: `/admin/money/refund?payment=${encodeURIComponent(`ps-${ref}`)}` });
  return {
    id: ref,
    ms,
    icon: "arrow-in",
    title: a?.name || personOf(t?.customer) || a?.number || a?.email || t?.customer?.email || ref,
    sub: `${how}, ${fmtWhen(ms)}`,
    value: n(kobo),
    status,
    statusTone: tone,
    lines: [
      ["Status", status],
      ["Paid by", how],
      ...(a?.number ? [["For", a.kind === "donation" ? "Donation" : a.number]] : []),
      ["Paystack ref", ref],
      ...(fee ? [["Paystack fee", n(fee)]] : []),
      ["When", up(fmtWhen(ms))],
    ],
    note: unbooked ? "Paystack has this money but our books do not. Check again to record it." : why,
    actions,
  };
}

export function refundRow(r, { canApprove = false, canFinish = false, canWithdraw = false, canCheck = false } = {}) {
  const [status, tone] = REFUND[r.status] || [up(r.status), "neutral"],
    ms = r.createdMs || at(r.createdAt);
  const actions = [];
  if (canApprove)
    actions.push({
      label: "Approve and send",
      main: true,
      body: { action: "refund.approve", id: r.id },
      confirm: {
        title: `Refund ${n(r.amountKobo)}?`,
        message: "The money goes back to the customer through Paystack. It cannot be called back.",
        label: "Approve and send",
      },
    });
  // Their own (the CEO or CFO): the screen asks for a password or fingerprint and sends it along.
  if (canFinish)
    actions.push({
      label: "Refund now",
      main: true,
      body: { action: "refund.approve", id: r.id },
      prove: { title: `Refund ${n(r.amountKobo)}?`, text: "It goes back to the customer. It cannot be called back." },
    });
  if (canApprove || canWithdraw)
    actions.push({ label: canWithdraw ? "Withdraw" : "Refuse", body: { action: "refund.decline", id: r.id } });
  if (canCheck) actions.push({ label: "Check again", main: true, body: { action: "refund.check", id: r.id } });
  return {
    id: r.id,
    ms,
    icon: "refresh",
    title: r.name || r.orderRef || r.reference,
    sub: `Refund, ${fmtWhen(ms)}`,
    value: n(r.amountKobo),
    status,
    statusTone: tone,
    lines: [
      ["Status", status],
      ["Why", r.reason || ""],
      ["Paystack ref", r.reference],
      ["Asked by", r.requestedBy || ""],
      ...(r.approvedBy ? [["Approved by", r.approvedBy]] : []),
      ...(r.creditNote ? [["Credit note", r.creditNote]] : []),
      ["When", up(fmtWhen(ms))],
    ],
    note: r.error || "",
    actions,
  };
}

/** Money Paystack sent out for us. */
export function transferRow(t) {
  const [status, tone] = OUT[t.status] || ["Being sent", "warning"],
    ms = at(t.transferred_at || t.createdAt || t.created_at),
    bank = t.recipient?.details || {};
  return {
    id: t.reference || String(t.id),
    ms,
    icon: "arrow-out",
    title: t.recipient?.name || bank.account_name || t.reference,
    sub: [t.reason, fmtWhen(ms)].filter(Boolean).join(", "),
    value: n(t.amount),
    status,
    statusTone: tone,
    lines: [
      ["Status", status],
      ...(bank.account_number ? [["Account", `${bank.bank_name || "Bank"}, ${bank.account_number}`]] : []),
      ...(t.reason ? [["For", t.reason]] : []),
      ["Reference", t.reference || ""],
      ["When", up(fmtWhen(ms))],
    ],
    note: OUT[t.status] ? "" : "It counts as paid only when Paystack confirms that the bank received it.",
    actions: [],
  };
}

/** Paystack paying our balance into the bank. `booked`: a person has confirmed it reached the bank. */
export function payoutRow(s, { booked = false, canPost = false } = {}) {
  const [word, wTone] = BANK[s.status] || ["On its way", "warning"],
    waits = s.status === "success" && !booked,
    ms = at(s.settlement_date || s.createdAt),
    amount = s.effective_amount ?? s.total_amount;
  const status = waits ? "Is it in the bank?" : word,
    tone = waits ? "warning" : wTone;
  return {
    id: String(s.id),
    ms,
    icon: "bank",
    title: "Paid to the bank",
    sub: fmtWhen(ms)
      .split(",")[0]
      .replace(/^[a-z]/, (x) => x.toUpperCase()),
    value: n(amount),
    status,
    statusTone: tone,
    lines: [
      ["Customers paid", n(s.total_processed)],
      ["Paystack fees", n(s.total_fees)],
      ["Paid to the bank", n(amount)],
      ["In our books", booked ? "Yes" : "Not yet"],
    ],
    note: waits
      ? "Look for this amount on the bank statement first. Then our books move it from Paystack to the bank."
      : "",
    actions:
      waits && canPost
        ? [{ label: "Yes, it is in the bank", main: true, body: { action: "confirmSettlement", id: String(s.id) } }]
        : [],
  };
}
