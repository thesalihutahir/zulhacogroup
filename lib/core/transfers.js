// Sending money out through Paystack (approved 27 Dec 2026): the rules and the words. Pure: no database, no network.
import { fmtWhen, naira } from "../format.js";
import { spendStep } from "./approvals.js";
import { spendLabel } from "./spend.js";
import { can, hasRole } from "./roles.js";

export const MIN_KOBO = 10000; // Paystack sends nothing under ₦100

/** What Paystack charges us to send this amount, in kobo: its fee, plus the ₦50 stamp duty on ₦10,000 and above
 *  (support.paystack.com/en/articles/2130370 and /7573314). The charge they report afterwards is what goes in the books. */
export function sendFee(kobo) {
  const fee = kobo <= 500000 ? 1000 : kobo <= 5000000 ? 2500 : 5000;
  return { fee, duty: kobo >= 1000000 ? 5000 : 0, total: fee + (kobo >= 1000000 ? 5000 : 0) };
}

/** Preparing is the "Prepare transfers and refunds" switch, so both of its permissions are needed. */
export const canPrepare = (staff) =>
  (can(staff, "finance:expenses_submit", "group") && can(staff, "payments:refund", "group")) || sendsAlone(staff);
const mayApprove = (staff) => can(staff, "finance:expenses_approve", "group");
/** The CEO and the CFO send their own transfers without a second person (user's decision, 28 Dec 2026, "for now"). They
 *  must prove who they are each time (lib/prove.js), and the other directors are told. Empty the list to undo it. */
const ALONE = ["ceo", "cfo"];
export const sendsAlone = (staff) =>
  !!staff && !staff.protected && ALONE.some((r) => hasRole(staff, r)) && mayApprove(staff);
/** The same two people refund a customer alone too, proved the same way (user's decision, 28 Dec 2026, "for now"). */
export const refundsAlone = (staff) => sendsAlone(staff) && can(staff, "payments:refund_approve", "group");

/**
 * May this person approve, and does that settle it? Another person than the one who asked, except the CEO and the
 * CFO, whose own transfers need nobody else (`alone`). For the rest, above the directors' limit both directors must agree; a director who prepared it has agreed by asking.
 */
export function evaluateTransfer({ transfer: t, actor, activeDirectors = 0, limits }) {
  if (t.status !== "awaiting_approval") return { ok: false, reason: "This has already been dealt with." };
  if (t.preparedByUid === actor.uid && sendsAlone(actor)) return { ok: true, completes: true, alone: true };
  if (t.preparedByUid === actor.uid)
    return { ok: false, reason: "Another person must approve money you asked to send." };
  if (!mayApprove(actor)) return { ok: false, reason: "You cannot approve transfers." };
  const given = t.approvals || [];
  if (given.some((a) => a.uid === actor.uid)) return { ok: false, reason: "You have already approved this." };
  const both =
    activeDirectors >= 2 && spendStep({ amount: t.amountKobo / 100, category: t.category }, limits) === "both";
  if (!both) return { ok: true, completes: true };
  const agreed = new Set(given.filter((a) => a.director).map((a) => a.uid));
  if (t.preparedByDirector) agreed.add(t.preparedByUid);
  if (actor.director === true) agreed.add(actor.uid);
  return { ok: true, completes: agreed.size >= 2 };
}
/** Who could give the next approval, for "Salihu will approve it". */
export const approversOf = (transfer, people, opts) =>
  people.filter(
    (p) =>
      p.active !== false && p.uid !== transfer.preparedByUid && evaluateTransfer({ transfer, actor: p, ...opts }).ok
  );

const WORDS = {
  awaiting_approval: ["Needs approval", "warning"],
  declined: ["Refused", "neutral"],
  withdrawn: ["Withdrawn", "neutral"],
  sending: ["No answer yet", "warning"],
  pending: ["Being sent", "warning"],
  otp: ["Needs a code", "warning"],
  received: ["Received", "success"],
  failed: ["Failed", "danger"],
  reversed: ["Came back", "danger"],
};
export const transferWords = (status) => WORDS[status] || [status, "neutral"];
/** What a payment slip says about the money: only what the bank has confirmed. */
export const slipStatus = (status) =>
  ({ received: "Received by the bank", failed: "Not sent", reversed: "Came back to us" })[status] || "On its way";
/** Handed to Paystack, no final answer yet. */
export const ON_ITS_WAY = ["sending", "pending", "otp"];
export const isOnItsWay = (t) => ON_ITS_WAY.includes(t.status);

const n = (kobo) => naira((Number(kobo) || 0) / 100);
const up = (s) => String(s || "").replace(/^[a-z]/, (x) => x.toUpperCase());
export const accountText = (to) =>
  `${to.bankName}, ${String(to.accountNumber || "").replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3")}`;

/** The heading of a transfer's page: what is true right now. */
export function transferTitle(t) {
  const v = n(t.amountKobo);
  return (
    {
      awaiting_approval: `${v} is waiting for approval`,
      declined: `${v} was refused`,
      withdrawn: `${v} was withdrawn`,
      received: `${v} was received`,
      failed: `${v} was not sent`,
      reversed: `${v} came back`,
      sending: `${v}: no answer yet`,
      otp: `${v} needs a code`,
    }[t.status] || `${v} is on its way`
  );
}

/** The five steps on the tracking screen: { title, sub, state: "done" | "now" | "next" | "bad" }. */
export function transferSteps(t) {
  const who = (name, ms) => [String(name || "").split(" ")[0], ms && fmtWhen(ms)].filter(Boolean).join(", ");
  const approvals = t.approvals || [],
    last = approvals[approvals.length - 1],
    steps = [{ title: "Prepared", sub: who(t.preparedBy, t.createdMs), state: "done" }];
  if (["declined", "withdrawn"].includes(t.status))
    return [...steps, { title: transferWords(t.status)[0], sub: who(t.declinedBy, t.declinedMs), state: "bad" }];
  if (t.status === "awaiting_approval")
    return [
      ...steps,
      {
        title: "Approved",
        sub: approvals.length ? `${who(last.name, last.at)}. One more to go` : "Waiting for a second person",
        state: "now",
      },
      { title: "Sent to Paystack", sub: "", state: "next" },
      { title: "Received", sub: "Only when Paystack confirms it", state: "next" },
    ];
  steps.push({
    title: last?.alone ? "Confirmed by the sender" : "Approved",
    sub: who(last?.name, last?.at),
    state: "done",
  });
  steps.push({
    title: "Sent to Paystack",
    sub: t.status === "sending" ? "Paystack has not answered yet" : `${up(fmtWhen(t.sentMs))}, reference ${t.number}`,
    state: t.status === "sending" ? "now" : "done",
  });
  if (t.status === "received")
    return [
      ...steps,
      { title: "Bank accepted it", sub: "", state: "done" },
      { title: "Received", sub: up(fmtWhen(t.receivedMs)), state: "done" },
    ];
  if (["failed", "reversed"].includes(t.status))
    return [...steps, { title: transferWords(t.status)[0], sub: t.error || up(fmtWhen(t.closedMs)), state: "bad" }];
  return [
    ...steps,
    {
      title: t.status === "otp" ? "Waiting for a code" : "Waiting for the bank",
      sub: t.status === "otp" ? "Paystack sent it to the company phone" : "Usually a few minutes",
      state: t.status === "sending" ? "next" : "now",
    },
    { title: "Received", sub: "Only when Paystack confirms it", state: "next" },
  ];
}

/** One transfer as a row of the Paystack screen and of Transactions. */
export function sentRow(t) {
  const [status, statusTone] = transferWords(t.status),
    ms = t.sentMs || t.createdMs;
  return {
    id: t.id,
    ms,
    href: `/admin/money/transfer/${t.id}`,
    icon: "arrow-out",
    title: t.to.accountName,
    sub: `${t.purpose}, ${fmtWhen(ms)}`,
    value: n(t.amountKobo),
    status,
    statusTone,
  };
}

/** Everything the transfer page shows, for the website and the app. */
export function transferView(t, { actor, activeDirectors, limits, balance = null, repeat = null, asOf = Date.now() }) {
  const chk = evaluateTransfer({ transfer: t, actor, activeDirectors, limits }),
    [status, tone] = transferWords(t.status),
    waits = t.status === "awaiting_approval",
    fee = t.feeKobo ?? sendFee(t.amountKobo).total;
  return {
    id: t.id,
    number: t.number,
    status: t.status,
    statusText: status,
    tone,
    title: waits && chk.ok ? (chk.alone ? "Send this transfer?" : "Approve transfer?") : transferTitle(t),
    sub: `To ${t.to.accountName}`,
    amount: t.amountKobo / 100,
    preparedBy: t.preparedBy,
    to: t.to,
    lines: [
      ["Account", accountText(t.to)],
      ["For", t.purpose],
      ["Recorded as", spendLabel(t.category)],
      ["Paystack fee", n(fee)],
      ...(waits && balance !== null ? [["From", `Paystack, ${n(balance)} available`]] : []),
      ["Asked", up(fmtWhen(t.createdMs))],
    ],
    bill: t.bill || null,
    steps: transferSteps(t),
    reference: t.number,
    checked: up(fmtWhen(t.checkedMs || t.sentMs || asOf)),
    error: t.error || "",
    repeat,
    canApprove: waits && chk.ok,
    completes: !!chk.completes,
    alone: !!chk.alone, // their own transfer: password or fingerprint
    canWithdraw: waits && t.preparedByUid === actor.uid,
    canCheck: isOnItsWay(t),
    canAgain: ["failed", "reversed", "declined", "withdrawn"].includes(t.status) && canPrepare(actor),
  };
}
