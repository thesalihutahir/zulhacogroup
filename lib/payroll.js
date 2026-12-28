import "server-only";
import crypto from "crypto";
import { db, FieldValue, snap } from "./firebase-admin";
import { calcPay } from "./core/payroll.js";
import { postJournal, addJournal, assertPeriodOpen } from "./ledger";
import { flagIssue, closeIssue, postOrFlag } from "./money-issues";
import { ps, transferKey, lookupKey, modeOf, keysDiffer, refused, sendingOff } from "./paystack";
import { notWhileClearing } from "./clearing";
import * as L from "./core/ledger.js";
import { sendFee } from "./core/transfers.js";

export const DEFAULT_PAYROLL_CONFIG = { deductions: [], taxBands: [], taxLabel: "Income tax", approvalsRequired: 1 };
export async function loadPayrollConfig() {
  try {
    const d = await db().collection("settings").doc("payroll").get();
    return d.exists ? { ...DEFAULT_PAYROLL_CONFIG, ...snap(d) } : DEFAULT_PAYROLL_CONFIG;
  } catch {
    return DEFAULT_PAYROLL_CONFIG;
  }
}
const lastDivision = (st) =>
  (st?.assignments || []).flatMap((a) => a.divisions || []).find((d) => d && d !== "*") || "group";

/** One staff member's line in a pay run. */
export function buildLine(profile, staff, config, adjustments = []) {
  const calc = calcPay({ basic: profile.basic, allowances: profile.allowances || [], adjustments }, config);
  return {
    uid: profile.uid,
    name: staff?.name || staff?.email || "Staff",
    director: staff?.director === true,
    email: staff?.email || "",
    division: profile.costDivision || lastDivision(staff),
    basic: profile.basic,
    allowances: profile.allowances || [],
    adjustments,
    calc,
    bank: profile.bank || null,
    payStatus: calc.net > 0 ? "pending" : "skipped",
  };
}
export const lineDivision = (d) => (d === "group" ? null : d);

export async function postApproval(run, by) {
  const lines = run.lines.map((l) => ({
    division: lineDivision(l.division),
    director: !!l.director,
    gross: l.calc.gross,
    employerPension: l.calc.employerPension,
    employerOther: l.calc.employerOther,
    net: l.calc.net,
    tax: l.calc.tax,
    pension: l.calc.pension,
    advance: l.calc.advance,
    other: l.calc.other,
  }));
  return postJournal({
    id: `payroll-${run.id}`,
    memo: `Payroll ${run.label}`,
    source: { type: "payroll", id: run.id, ref: run.label },
    lines: L.payrollApproved(lines),
    by,
  });
}
export async function createPayslips(run) {
  for (const l of run.lines)
    await db()
      .collection("payslips")
      .doc(`${run.id}_${l.uid}`)
      .set({
        runId: run.id,
        uid: l.uid,
        name: l.name,
        month: run.month,
        label: run.label,
        division: l.division,
        calc: l.calc,
        basic: l.basic,
        allowances: l.allowances || [],
        adjustments: l.adjustments || [],
        status: "approved",
        createdAt: FieldValue.serverTimestamp(),
      });
}

/** Change one line of a run. When the line becomes paid, its journal and payslip status are written in the
 *  same transaction, so the books and the run can't disagree after a crash or a double tap. When a paid line comes
 *  back (Paystack reversed the transfer), its journal is reversed the same way and the run is open again.
 *  `when(line)` may refuse: if it returns false nothing changes and null is returned. */
export async function updateRunLine(runId, uid, patch, by, { when } = {}) {
  const ref = db().collection("payrollRuns").doc(runId);
  const paying = patch.payStatus === "paid";
  // Money may already have moved (a Paystack transfer webhook), so a closed month must not stop the line being
  // updated: the entry is kept as an open money problem and posted when the books open.
  let closed = null;
  await assertPeriodOpen().catch((e) => {
    closed = e;
  });
  let run = null,
    waiting = null,
    undone = null;
  await db().runTransaction(async (tx) => {
    run = waiting = undone = null;
    const s = await tx.get(ref);
    if (!s.exists) throw new Error("Run not found.");
    const r = snap(s),
      before = r.lines.find((l) => l.uid === uid);
    if (!before) throw new Error("Line not found.");
    if (when && !when(before)) return;
    const reversals = before.reversals || 0,
      cameBack = before.payStatus === "paid" && !!patch.payStatus && !paying;
    const jid = `payroll-paid-${runId}-${uid}${reversals ? `-r${reversals}` : ""}`,
      jref = db().collection("journals").doc(jid);
    const jd = paying || cameBack ? await tx.get(jref) : null;
    const line = { ...before, ...patch, ...(cameBack ? { reversals: reversals + 1, paidAt: null } : {}) };
    const lines = r.lines.map((l) => (l.uid === uid ? line : l));
    const done = lines.every((l) => ["paid", "skipped"].includes(l.payStatus));
    tx.update(ref, {
      lines,
      ...(done && r.status !== "paid" ? { status: "paid", paidAt: FieldValue.serverTimestamp() } : {}),
      ...(!done && r.status === "paid" ? { status: "paying" } : {}),
    });
    if (paying && line.calc.net > 0 && !jd.exists) {
      const journal = {
        id: jid,
        memo: `Pay ${line.name} (${r.label})`,
        source: { type: "payroll-paid", id: runId, ref: r.label },
        lines: L.payrollPaid({
          division: lineDivision(line.division),
          net: line.calc.net,
          method: line.paidVia === "paystack" ? "paystack" : "transfer",
        }),
        by: by || "system",
      };
      if (closed) waiting = journal;
      else addJournal(tx, journal);
    }
    if (cameBack) {
      undone = jid;
      if (jd.exists && !jd.data().reversed) {
        const journal = {
          id: `reverse-${jid}`,
          memo: `Reversal of ${jd.data().memo}: the transfer came back`,
          source: { type: "reversal", id: jid },
          lines: L.reverseLines(jd.data().lines),
          by: by || "system",
        };
        if (closed) waiting = journal;
        else {
          addJournal(tx, journal);
          tx.update(jref, { reversed: true, reversedBy: by || null, reversedAt: FieldValue.serverTimestamp() });
        }
      }
    }
    if (paying || cameBack)
      tx.set(
        db().collection("payslips").doc(`${runId}_${uid}`),
        paying ? { status: "paid", paidAt: FieldValue.serverTimestamp() } : { status: "approved", paidAt: null },
        { merge: true }
      );
    run = { ...r, lines };
  });
  // If the payment itself was still waiting to be posted, there is nothing left to post now that it came back.
  if (undone) await closeIssue(undone, by, "The transfer came back before it was posted.");
  if (waiting)
    await flagIssue({
      id: waiting.id,
      title: "A salary payment is not in the books",
      detail: closed.message,
      journal: { ...waiting, date: Date.now() },
    });
  return run;
}

// ---------- Paystack transfers ----------
// Sending money needs its own key (see lib/paystack.js). Looking up banks and names works with either key.
const send = (path, opts = {}) => ps(path, { ...opts, key: transferKey() });
const look = (path) => ps(path, { key: lookupKey() });
/** Can this site send money out? */
export const transfersReady = () => !!transferKey() && !keysDiffer();
/** Can this site look up banks and account names? */
export const paystackReady = () => !!lookupKey();
export async function paystackBalance() {
  const j = await look("/balance");
  return (j.data || []).find((b) => b.currency === "NGN")?.balance ?? 0;
}
export async function listBanks() {
  const j = await look("/bank?country=nigeria&perPage=200&currency=NGN");
  return (j.data || []).map((b) => ({ code: b.code, name: b.name }));
}
export async function resolveAccount(accountNumber, bankCode) {
  const j = await look(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`
  );
  return j.data?.account_name || "";
}

async function ensureRecipient(uid, bank, name) {
  const pref = db().collection("payrollProfiles").doc(uid),
    pd = await pref.get(),
    p = pd.exists ? snap(pd) : {};
  // Test and live recipients are different at Paystack, so the kind of key is part of it.
  const fingerprint = `${modeOf(transferKey())}:${bank.bankCode}:${bank.accountNumber}`;
  if (p.recipientCode && p.recipientFor === fingerprint) return p.recipientCode;
  const j = await send("/transferrecipient", {
    method: "POST",
    body: {
      type: "nuban",
      name: bank.accountName || name,
      account_number: bank.accountNumber,
      bank_code: bank.bankCode,
      currency: "NGN",
    },
  });
  await pref.set({ recipientCode: j.data.recipient_code, recipientFor: fingerprint }, { merge: true });
  return j.data.recipient_code;
}

/** One person's transfer in one run has one reference, the same on every retry, so Paystack can't pay it twice.
 *  Only after Paystack has said for certain that a try failed does the next try get a new number.
 *  Paystack's rule: 16 to 50 characters, lowercase letters, digits, dash and underscore. */
export function transferReference(runId, uid, attempt = 1) {
  const run = String(runId)
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase()
    .slice(0, 12);
  const h = crypto.createHash("sha256").update(`${runId}|${uid}`).digest("hex").slice(0, 16);
  return `zgp-${run}-${h}-${attempt}`;
}

/** What Paystack says about a transfer: "success", "failed", "moving", "otp" or "none" (it never received it).
 *  Throws when there is no clear answer, and then nothing may be sent again. */
export async function transferState(reference) {
  let d;
  try {
    d = (await send(`/transfer/verify/${encodeURIComponent(reference)}`)).data || {};
  } catch (e) {
    if (e.status === 404 || (e.status === 400 && /not found/i.test(e.message))) return { state: "none", data: {} };
    throw e;
  }
  const s = String(d.status || "").toLowerCase();
  if (s === "success") return { state: "success", data: d };
  if (["failed", "reversed", "abandoned", "rejected", "blocked"].includes(s)) return { state: "failed", data: d };
  if (s === "otp") return { state: "otp", data: d };
  if (!s) throw new Error("Paystack gave no status for this transfer.");
  return { state: "moving", data: d };
}

const OTP_NOTE =
  "Paystack is waiting for a one-time code. Approve it in the Paystack dashboard, or turn the code off there.";
const LOST_MS = 10 * 60000;
/** Has this line been handed to Paystack without a final answer yet? */
export const inFlight = (l) => ["sending", "queued"].includes(l.payStatus);
const unsettled = (l) => !!l.transferRef && !l.transferClosed && l.payStatus !== "paid" && l.payStatus !== "skipped";

/** Ask Paystack about every transfer of a run we have no final answer for, and bring the run up to date.
 *  Never sends money. Returns the fresh run and the names it could not get an answer for. */
export async function checkTransfers(runId, by = "Paystack") {
  const load = async () => snap(await db().collection("payrollRuns").doc(runId).get());
  const run = await load(),
    unclear = [];
  for (const l of run.lines.filter(unsettled)) {
    let r;
    try {
      r = await transferState(l.transferRef);
    } catch {
      unclear.push(l.name);
      continue;
    }
    const same = (x) => x.transferRef === l.transferRef && unsettled(x);
    if (r.state === "success") await handleTransferEvent("transfer.success", { ...r.data, reference: l.transferRef });
    else if (r.state === "failed")
      await handleTransferEvent(r.data.status === "reversed" ? "transfer.reversed" : "transfer.failed", {
        ...r.data,
        reference: l.transferRef,
      });
    else if (r.state === "none") {
      // Paystack never got it. Give a request that is still on its way time to land before calling it failed.
      if (l.payStatus !== "failed" && Date.now() - (l.sentMs || 0) > LOST_MS)
        await updateRunLine(
          runId,
          l.uid,
          { payStatus: "failed", error: "Paystack never received this payment, so no money moved." },
          by,
          { when: same }
        );
    } else
      await updateRunLine(runId, l.uid, { payStatus: "queued", error: r.state === "otp" ? OTP_NOTE : null }, by, {
        when: same,
      });
  }
  return { run: await load(), unclear };
}

/** What Paystack must hold to pay these lines: the pay and its charge for each transfer, in kobo. */
export const payrollNeed = (lines) =>
  lines
    .filter((l) => ["pending", "failed"].includes(l.payStatus) && l.calc.net > 0)
    .reduce((s, l) => s + l.calc.net + sendFee(l.calc.net).total, 0);
/** Salaries on their way out, in kobo: gone from the Paystack balance, not yet in our books. */
export async function payrollOnItsWayKobo() {
  const s = await db().collection("payrollRuns").where("status", "==", "paying").limit(12).get();
  return s.docs
    .flatMap((d) => d.data().lines || [])
    .filter(inFlight)
    .reduce((k, l) => k + l.calc.net + sendFee(l.calc.net).total, 0);
}

/** Send pending or failed lines of an approved run through Paystack bulk transfer.
 *  Every earlier try is checked with Paystack first; a line with no clear answer is left alone.
 *  Returns { queued, unclear, refused }: names in the last two were not confirmed as sent. */
export async function sendTransfers(run, by) {
  if (!transfersReady()) throw new Error(sendingOff());
  await notWhileClearing();
  const chk = await checkTransfers(run.id, by),
    lines = chk.run.lines;
  const payable = (l) => ["pending", "failed"].includes(l.payStatus) && l.calc.net > 0;
  const todo = lines.filter((l) => payable(l) && !chk.unclear.includes(l.name));
  if (!todo.length)
    throw new Error(
      chk.unclear.length || lines.some(inFlight)
        ? "Paystack has not given a final answer for the payments already sent. Nothing was sent again. Check in a few minutes."
        : "There is nothing left to pay in this run."
    );
  const missing = todo.filter((l) => !l.bank?.accountNumber || !l.bank?.bankCode);
  if (missing.length) throw new Error(`Bank details are missing for: ${missing.map((l) => l.name).join(", ")}.`);
  const need = payrollNeed(todo),
    bal = await paystackBalance();
  if (bal < need)
    throw new Error(
      `Your Paystack balance (${(bal / 100).toLocaleString("en-NG")}) is lower than this payout with its fees (${(need / 100).toLocaleString("en-NG")}). Fund the balance first.`
    );
  const items = [];
  for (const l of todo) {
    const recipient = await ensureRecipient(l.uid, l.bank, l.name);
    const attempt = l.transferRef && l.transferClosed ? (l.transferTry || 1) + 1 : l.transferTry || 1,
      reference = transferReference(run.id, l.uid, attempt);
    // Write down what is about to happen before Paystack is called: if we crash now, the next try checks first.
    await db()
      .collection("payrollTransfers")
      .doc(reference)
      .set({ reference, runId: run.id, uid: l.uid, amount: l.calc.net, createdAt: FieldValue.serverTimestamp() });
    const claimed = await updateRunLine(
      run.id,
      l.uid,
      {
        payStatus: "sending",
        transferRef: reference,
        transferTry: attempt,
        transferClosed: false,
        sentMs: Date.now(),
        error: null,
      },
      by,
      { when: (x) => payable(x) && (x.transferRef || null) === (l.transferRef || null) }
    );
    if (claimed) items.push({ l, recipient, reference });
  }
  if (!items.length) throw new Error("Someone else is already sending this run.");
  await db()
    .collection("payrollRuns")
    .doc(run.id)
    .update({ status: "paying", disbursedBy: by, disbursedAt: FieldValue.serverTimestamp() });
  const out = { queued: 0, unclear: [...chk.unclear], refused: [], reason: "" };
  for (let i = 0; i < items.length; i += 50) {
    const chunk = items.slice(i, i + 50);
    let patch = { payStatus: "queued", error: null };
    try {
      await send("/transfer/bulk", {
        method: "POST",
        timeout: 30000,
        body: {
          currency: "NGN",
          source: "balance",
          transfers: chunk.map((x) => ({
            amount: x.l.calc.net,
            recipient: x.recipient,
            reference: x.reference,
            reason: `Salary ${run.label}`,
          })),
        },
      });
      out.queued += chunk.length;
    } catch (e) {
      const names = chunk.map((x) => x.l.name);
      if (refused(e)) {
        patch = { payStatus: "failed", error: String(e.message).slice(0, 200) };
        out.refused.push(...names);
        out.reason = e.message;
      } else {
        patch = { error: "Paystack did not answer. Check before paying again; the money may have moved." };
        out.unclear.push(...names);
      }
    }
    // A very quick webhook may already have finished a line: only touch lines still marked as being sent.
    for (const x of chunk)
      await updateRunLine(run.id, x.l.uid, patch, by, {
        when: (l) => l.payStatus === "sending" && l.transferRef === x.reference,
      });
  }
  return out;
}

/** Record that a line was paid outside Paystack. Refused while Paystack may still be paying it. */
export async function markPaidByHand(runId, uid, reference, by) {
  const done = await updateRunLine(
    runId,
    uid,
    {
      payStatus: "paid",
      paidVia: "manual",
      paidAt: Date.now(),
      manualRef: String(reference || "").slice(0, 100),
      error: null,
    },
    by,
    { when: (l) => ["pending", "failed"].includes(l.payStatus) && l.calc.net > 0 }
  );
  if (!done)
    throw new Error(
      "This payment is already paid or is with Paystack. Check with Paystack first, so nobody is paid twice."
    );
  return done;
}

/** Paystack says a transfer succeeded, failed or was reversed (webhook, or our own check). */
export async function handleTransferEvent(event, data) {
  const reference = String(data?.reference || "");
  const m = reference ? await db().collection("payrollTransfers").doc(reference).get() : null;
  if (!m?.exists) return "unknown";
  const { runId, uid } = snap(m);
  const mine = (l) => !l.transferRef || l.transferRef === reference;
  if (event === "transfer.success") {
    let twice = null;
    await updateRunLine(
      runId,
      uid,
      {
        payStatus: "paid",
        paidVia: "paystack",
        paidRef: reference,
        paidAt: Date.now(),
        transferClosed: true,
        error: null,
      },
      "Paystack",
      {
        when: (l) => {
          // Paid another way already, or a newer try exists: money may have left twice, so a person must look.
          twice = (l.payStatus === "paid" && l.paidRef !== reference) || !mine(l) ? l : null;
          return l.payStatus !== "paid" && mine(l);
        },
      }
    );
    if (twice)
      await flagIssue({
        id: `paid-twice-${reference}`,
        title: `${twice.name} may have been paid twice`,
        detail: `Paystack completed transfer ${reference}, but this salary was already paid or is being paid another way.`,
      });
    const fee = Number(data?.fee_charged) || 0;
    if (fee > 0)
      await postOrFlag(
        {
          id: `fee-transfer-${reference}`,
          memo: `Paystack transfer fee ${reference}`,
          source: { type: "paystack_fee", id: reference },
          lines: L.paymentFee({ division: "group", amount: fee }),
          by: "Paystack",
        },
        { title: "A transfer fee is not in the books" }
      );
  } else if (event === "transfer.failed" || event === "transfer.reversed")
    // An answer about an older try, or about a salary paid another way, must not reopen the line.
    await updateRunLine(
      runId,
      uid,
      {
        payStatus: "failed",
        transferClosed: true,
        error: String(data?.gateway_response || data?.message || event.replace("transfer.", "Transfer ")).slice(0, 200),
      },
      "Paystack",
      { when: (l) => mine(l) && (l.payStatus !== "paid" || l.paidRef === reference) }
    );
  return "ok";
}
