import "server-only";
import crypto from "crypto";
import { db, FieldValue, snap } from "./firebase-admin";
import { calcPay } from "./core/payroll.js";
import { postJournal, addJournal, assertPeriodOpen } from "./ledger";
import * as L from "./core/ledger.js";

export const DEFAULT_PAYROLL_CONFIG = { deductions: [], taxBands: [], taxLabel: "Income tax", approvalsRequired: 2 };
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
 *  same transaction, so the books and the run can't disagree after a crash or a double tap. */
export async function updateRunLine(runId, uid, patch, by) {
  const ref = db().collection("payrollRuns").doc(runId);
  const paying = patch.payStatus === "paid";
  // Money may already have moved (a Paystack transfer webhook), so a closed month must not stop the line being
  // marked paid: the journal is skipped and logged for the CFO to post by hand, as before.
  let periodOpen = true;
  if (paying)
    await assertPeriodOpen().catch((e) => {
      periodOpen = false;
      console.error("payroll paid journal skipped", runId, uid, e.message);
    });
  let run = null;
  await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) throw new Error("Run not found.");
    const jref = db().collection("journals").doc(`payroll-paid-${runId}-${uid}`);
    const posted = paying ? (await tx.get(jref)).exists : true;
    const r = snap(s),
      lines = r.lines.map((l) => (l.uid === uid ? { ...l, ...patch } : l));
    const line = lines.find((l) => l.uid === uid);
    if (!line) throw new Error("Line not found.");
    const done = lines.every((l) => ["paid", "skipped"].includes(l.payStatus));
    tx.update(ref, {
      lines,
      ...(done && r.status !== "paid" ? { status: "paid", paidAt: FieldValue.serverTimestamp() } : {}),
    });
    if (paying && periodOpen && line.calc.net > 0 && !posted)
      addJournal(tx, {
        id: jref.id,
        memo: `Pay ${line.name} (${r.label})`,
        source: { type: "payroll-paid", id: runId, ref: r.label },
        lines: L.payrollPaid({ division: lineDivision(line.division), net: line.calc.net }),
        by: by || "system",
      });
    if (paying)
      tx.set(
        db().collection("payslips").doc(`${runId}_${uid}`),
        { status: "paid", paidAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    run = { ...r, lines };
  });
  return run;
}

// ---------- Paystack transfers ----------
// Payroll uses the transfer key when one is set (see lib/paystack.js), so the website's payment key cannot send money out.
const key = () => process.env.PAYSTACK_TRANSFER_KEY || process.env.PAYSTACK_SECRET_KEY;
async function ps(path, { method = "GET", body } = {}) {
  const r = await fetch(`https://api.paystack.co${path}`, {
    method,
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status === false) throw new Error(j.message || `Paystack error ${r.status}`);
  return j;
}
export const paystackReady = () => !!key();
export async function paystackBalance() {
  const j = await ps("/balance");
  return (j.data || []).find((b) => b.currency === "NGN")?.balance ?? 0;
}
export async function listBanks() {
  const j = await ps("/bank?country=nigeria&perPage=200&currency=NGN");
  return (j.data || []).map((b) => ({ code: b.code, name: b.name }));
}
export async function resolveAccount(accountNumber, bankCode) {
  const j = await ps(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`
  );
  return j.data?.account_name || "";
}

async function ensureRecipient(uid, bank, name) {
  const pref = db().collection("payrollProfiles").doc(uid),
    pd = await pref.get(),
    p = pd.exists ? snap(pd) : {};
  const fingerprint = `${bank.bankCode}:${bank.accountNumber}`;
  if (p.recipientCode && p.recipientFor === fingerprint) return p.recipientCode;
  const j = await ps("/transferrecipient", {
    method: "POST",
    body: {
      type: "nuban",
      name: bank.accountName || name,
      account_number: bank.accountNumber,
      bank_code: bank.bankCode,
      currency: "NGN",
    },
  });
  await pref.update({ recipientCode: j.data.recipient_code, recipientFor: fingerprint });
  return j.data.recipient_code;
}
/** Send pending or failed lines of an approved run through Paystack bulk transfer. Returns how many were queued. */
export async function sendTransfers(run, by) {
  const todo = run.lines.filter((l) => ["pending", "failed"].includes(l.payStatus) && l.calc.net > 0);
  if (!todo.length) throw new Error("There is nothing left to pay in this run.");
  const missing = todo.filter((l) => !l.bank?.accountNumber || !l.bank?.bankCode);
  if (missing.length) throw new Error(`Bank details are missing for: ${missing.map((l) => l.name).join(", ")}.`);
  const need = todo.reduce((s, l) => s + l.calc.net, 0),
    bal = await paystackBalance();
  if (bal < need)
    throw new Error(
      `Your Paystack balance (${(bal / 100).toLocaleString("en-NG")}) is lower than this payout (${(need / 100).toLocaleString("en-NG")}). Fund the balance first.`
    );
  const items = [];
  for (const l of todo) {
    const recipient = await ensureRecipient(l.uid, l.bank, l.name);
    const reference = `zgp-${run.id.replace(/[^a-z0-9]/gi, "").toLowerCase()}-${l.uid.slice(0, 8).toLowerCase()}-${crypto.randomBytes(3).toString("hex")}`;
    await db()
      .collection("payrollTransfers")
      .doc(reference)
      .set({ reference, runId: run.id, uid: l.uid, amount: l.calc.net, createdAt: FieldValue.serverTimestamp() });
    items.push({ l, recipient, reference });
  }
  for (let i = 0; i < items.length; i += 50) {
    const chunk = items.slice(i, i + 50);
    await ps("/transfer/bulk", {
      method: "POST",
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
    for (const x of chunk)
      await updateRunLine(run.id, x.l.uid, { payStatus: "queued", transferRef: x.reference, error: null }, by);
  }
  await db()
    .collection("payrollRuns")
    .doc(run.id)
    .update({ status: "paying", disbursedBy: by, disbursedAt: FieldValue.serverTimestamp() });
  return items.length;
}
/** Paystack webhook: a transfer succeeded, failed or was reversed. */
export async function handleTransferEvent(event, data) {
  const m = await db()
    .collection("payrollTransfers")
    .doc(String(data?.reference || ""))
    .get();
  if (!m.exists) return "unknown";
  const { runId, uid } = snap(m);
  if (event === "transfer.success")
    await updateRunLine(runId, uid, { payStatus: "paid", paidAt: Date.now(), error: null }, "Paystack");
  else if (event === "transfer.failed" || event === "transfer.reversed")
    await updateRunLine(
      runId,
      uid,
      { payStatus: "failed", error: String(data?.reason || data?.message || event).slice(0, 200) },
      "Paystack"
    );
  return "ok";
}
