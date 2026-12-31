import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { normalizeStaff } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { listStaff } from "@/lib/queries";
import { ps, paystackOn, paystackMode, paymentsKey, lookupKey } from "@/lib/paystack";
import { canRefund, seesRefund, canApproveRefund, canFinishRefund } from "@/lib/refunds";
import { beforeFresh, freshStart } from "@/lib/clearing";
import { openIssues } from "@/lib/money-issues";
import { fmtWhen, naira } from "@/lib/format";
import { paymentRow, refundRow, transferRow, payoutRow, howOf } from "@/lib/core/money-view.js";
import { canPrepare, evaluateTransfer, refundsAlone, sentRow } from "@/lib/core/transfers.js";
import { approvalWorld, isOurTransfer, listTransfers, onItsWayKobo } from "@/lib/transfers";
import { seesTotals, bookedIn, loadTotals } from "@/lib/money-page";

// The Paystack screen (approved 27 Dec 2026), for the website and the app. Every figure under "Available now" and every
// status comes from Paystack at the moment the page opens; Refresh asks again. The keys never leave the server.

const docs = async (q) => (await q.get()).docs.map(snap);
const TIMEOUT = 8000;
const ask = (path, key = paymentsKey()) => ps(path, { key, timeout: TIMEOUT }).then((j) => j.data || []);
const quiet = (p) => p.catch((e) => (console.error("paystack page", e.message), null));

/** What Paystack says it holds for us now: { amount, when } or { error } when it does not answer. null: not set up. */
export async function liveBalance() {
  if (!lookupKey()) return null;
  try {
    const b = (await ask("/balance", lookupKey())).find((x) => x.currency === "NGN");
    return { amount: (Number(b?.balance) || 0) / 100, when: fmtWhen(Date.now()) };
  } catch (e) {
    console.error("paystack balance", e.message);
    return { error: "Paystack did not answer. Try again in a minute." };
  }
}

export async function loadPaystack(me) {
  const on = paystackOn(),
    whole = seesTotals(me),
    vis = visibleDivisions(me, "payments:view"),
    inScope = (d) => !vis || !d || d === "group" || vis.includes(d),
    canPost = can(me, "finance:journals_post"),
    seesPay = can(me, "payroll:view_all"),
    canResolve = can(me, "payments:record"),
    refunds$ = canRefund(me);
  const seesSent = whole || canPrepare(me) || can(me, "finance:expenses_approve");
  const [attempts, refunds, disputes, issues, booked, balance, live$, sent$, payouts$, ours$, world, freshAt] =
    await Promise.all([
      docs(db().collection("paymentAttempts").orderBy("createdMs", "desc").limit(60)),
      docs(db().collection("refunds").orderBy("createdAt", "desc").limit(50)),
      docs(db().collection("disputes").limit(50)),
      openIssues(),
      whole ? docs(db().collection("paystackSettlements").limit(200)) : [],
      on && whole ? liveBalance() : null,
      on ? quiet(ask("/transaction?perPage=60")) : null,
      on && whole ? quiet(ask("/transfer?perPage=50", lookupKey())) : null,
      on && whole ? quiet(ask("/settlement?perPage=50")) : null,
      seesSent ? listTransfers() : [],
      seesSent ? approvalWorld() : null,
      freshStart(),
    ]);
  // Rows from before the fresh start are inside the opening balance. null (no answer) stays null.
  const since = (rows) => rows && rows.filter((r) => !beforeFresh(r, freshAt)),
    [live, sent, payouts] = [live$, sent$, payouts$].map(since);
  const now = new Map((live || []).map((t) => [t.reference, t])),
    ours = new Set(attempts.map((a) => a.reference));
  const pays = attempts
    .filter((a) => inScope(a.division))
    .map((a) => paymentRow(a, now.get(a.reference), { canRefund: canRefund(me, a.division), canResolve }));
  // Paid on Paystack without passing through our own pay page (a monthly donation, or a link made on Paystack).
  if (whole)
    for (const t of live || []) if (!ours.has(t.reference) && t.status !== "abandoned") pays.push(paymentRow(null, t));
  const mine = refunds.filter((r) => inScope(r.division));
  const refundRows = mine.map((r) => ({
    waits: r.status === "awaiting_approval" && (canApproveRefund(me, r) || canFinishRefund(me, r)),
    ...refundRow(r, {
      canApprove: r.status === "awaiting_approval" && canApproveRefund(me, r),
      canFinish: r.status === "awaiting_approval" && canFinishRefund(me, r),
      canWithdraw: r.status === "awaiting_approval" && r.requestedByUid === me.uid,
      canCheck: ["sending", "unconfirmed", "pending"].includes(r.status) && seesRefund(me, r.division),
    }),
  }));
  const isPay = (t) => String(t.reference || "").startsWith("zgp-"),
    // Our own transfers come from our record of them; the rest (salaries, or made on Paystack itself) from Paystack.
    out = [
      ...ours$.map(sentRow),
      ...(sent || []).filter((t) => !isOurTransfer(t.reference) && (seesPay || !isPay(t))).map(transferRow),
    ],
    isBooked = new Set(booked.filter((s) => s.confirmed).map((s) => String(s.id)));

  const needs = [
    ...ours$
      .filter((t) => evaluateTransfer({ transfer: t, actor: me, ...world.opts }).ok || t.status === "otp")
      .map((t) => ({ ...sentRow(t), tone: "warning", sub: `${t.purpose}, from ${t.preparedBy}` })),
    ...refundRows.filter((r) => r.waits).map((r) => ({ ...r, tone: "warning" })),
    ...pays
      .filter((r) => ["Wrong amount", "Look into it", "Not in our books yet"].includes(r.status))
      .map((r) => ({ ...r, icon: "alert", tone: "danger" })),
    ...issues
      .filter((i) => inScope(i.division))
      .map((i) => ({
        id: i.id,
        icon: "alert",
        tone: "danger",
        title: i.title,
        sub: fmtWhen(i.createdMs),
        lines: [["When", fmtWhen(i.createdMs)]],
        note: i.detail || "",
        actions: !canPost
          ? []
          : [
              ...(i.journal
                ? [{ label: "Put it in the books", main: true, body: { action: "issue.retry", id: i.id } }]
                : []),
              {
                label: "Close with a note",
                body: { action: "issue.close", id: i.id },
                ask: { key: "note", title: "What did you do about it?", label: "Your note" },
              },
            ],
      })),
    ...(vis ? [] : disputes)
      .filter((d) => d.event !== "charge.dispute.resolve" && d.status !== "resolved")
      .map((d) => ({
        id: d.id,
        icon: "alert",
        tone: "danger",
        title: "A customer disputes a payment",
        sub: d.dueAt ? `Answer by ${fmtWhen(d.dueAt).split(",")[0]}` : d.reference,
        value: d.amount ? naira(d.amount / 100) : undefined,
        lines: [["Paystack ref", d.reference]],
        note: "Answer it on the Paystack website before the date, or the customer gets the money back.",
        actions: [],
      })),
  ];
  const newest = (a, b) => b.ms - a.ms;
  return {
    paystackOn: on,
    test: paystackMode() === "test",
    balance,
    canRefund: refunds$,
    canSend: canPrepare(me),
    email: me.email || "", // for the password check on their own refund
    needs,
    silent: on && live === null, // Paystack did not answer: the rows are what we last knew
    tabs: [
      {
        id: "in",
        label: "Payments in",
        rows: [...pays, ...refundRows.filter((r) => !r.waits)].sort(newest).slice(0, 80),
      },
      ...(seesSent
        ? [{ id: "out", label: "Sent out", rows: out.sort(newest), failed: on && whole && sent === null }]
        : []),
      ...(whole
        ? [
            {
              id: "bank",
              label: "Paid to bank",
              rows: (payouts || [])
                .map((s) => payoutRow(s, { booked: isBooked.has(String(s.id)), canPost }))
                .sort(newest),
              failed: on && payouts === null,
            },
          ]
        : []),
    ],
  };
}

/** Paystack against our books, for "Where the money is". null when either side cannot be read. */
export async function comparePaystack(staff) {
  if (!seesTotals(staff)) return null;
  const [live, booked, onWay] = await Promise.all([liveBalance(), bookedIn("1020"), onItsWayKobo()]);
  if (!live) return null;
  // Money on its way out has left Paystack, but our books wait until the bank confirms it.
  const moving = onWay / 100;
  return live.error
    ? live
    : { ...live, ours: booked, moving, diff: Math.round((live.amount - booked + moving) * 100) / 100 };
}

/** "Where the money is": every place with its amount from our books, and Paystack checked against them. */
export async function loadWhere(staff) {
  const [totals, compare] = await Promise.all([loadTotals(staff), comparePaystack(staff)]);
  if (!totals) return null;
  const says =
    !compare || compare.error
      ? null
      : compare.diff
        ? `Paystack says ${naira(compare.amount)}`
        : `Live, ${compare.when}`;
  return { ...totals, places: totals.places.map((p) => (p.id === "1020" && says ? { ...p, note: says } : p)), compare };
}

const REASONS = [
  "Customer cancelled",
  "We could not do the job",
  "Paid twice",
  "Paid too much",
  "Problem with the work",
  "Something else",
];
const HOLDS = ["awaiting_approval", "sending", "unconfirmed", "pending", "processed"];

/** The refund screen: the payment being returned and who will approve it, or the payments to choose from.
 *  null when this person cannot ask for refunds. */
export async function loadRefund(me, paymentId = "") {
  if (!canRefund(me) && !(visibleDivisions(me, "payments:refund") || []).length) return null;
  const orderOf = async (p) => (p.orderId ? await db().collection("orders").doc(p.orderId).get() : null);
  if (!paymentId) {
    const rows = await docs(db().collection("payments").where("method", "==", "paystack").limit(200));
    rows.sort((a, b) => (b.at?.toMillis?.() || b.at || 0) - (a.at?.toMillis?.() || a.at || 0));
    const list = await Promise.all(
      rows.slice(0, 40).map(async (p) => {
        const o = await orderOf(p),
          div = o?.exists ? o.data().division : null;
        return (
          canRefund(me, div) && {
            id: p.id,
            name: (o?.exists && o.data().customer?.name) || p.ref,
            sub: `${p.ref}, ${fmtWhen(p.at?.toMillis?.() || p.at)}`,
            amount: p.amount,
          }
        );
      })
    );
    return { payments: list.filter(Boolean) };
  }
  const d = await db().collection("payments").doc(paymentId).get();
  if (!d.exists || d.data().method !== "paystack") return { missing: true };
  const p = snap(d),
    o = await orderOf(p),
    division = o?.exists ? o.data().division : null;
  if (!canRefund(me, division)) return null;
  const [held, a, staff] = await Promise.all([
    docs(db().collection("refunds").where("paymentId", "==", paymentId)),
    db().collection("paymentAttempts").doc(String(p.reference)).get(),
    listStaff(),
  ]);
  const used = held.filter((r) => HOLDS.includes(r.status)).reduce((s, r) => s + r.amountKobo, 0),
    at = a.exists ? a.data() : {},
    how = at.channel || at.method;
  const approvers = staff
    .map((s) => normalizeStaff(s.uid, s, protectedUid()))
    .filter((s) => s.active !== false && canApproveRefund(s, { requestedByUid: me.uid, division }))
    .map((s) => s.name || s.email);
  return {
    payment: {
      id: p.id,
      name: (o?.exists && o.data().customer?.name) || p.ref,
      amount: p.amount,
      sub: `${naira(p.amount)} by ${howOf(how).toLowerCase()} ${fmtWhen(p.at?.toMillis?.() || p.at)}`,
      max: Math.max(0, Math.round(p.amount * 100) - used) / 100,
      back: ["card", "saved"].includes(how) ? "The same card" : "The same bank account",
      reference: p.reference,
      fee: (at.feesKobo || 0) / 100,
    },
    alone: refundsAlone(me), // no second person: their password or fingerprint instead
    email: me.email || "",
    approvers,
    reasons: REASONS,
  };
}
