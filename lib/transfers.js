import "server-only";
import crypto from "crypto";
import { db, FieldValue, snap } from "./firebase-admin";
import { nextNumber } from "./finance";
import { keepBill } from "./bills";
import { getSettings } from "./settings";
import { listStaff } from "./queries";
import { protectedUid } from "./roles-store";
import { flagIssue, postOrFlag } from "./money-issues";
import { notifyDirectors, notifyUser } from "./notify";
import { getSecurity, verifyChallenge } from "./mfa";
import { proveIdentity } from "./prove";
import { notWhileClearing } from "./clearing";
import { lookupKey, modeOf, ps, transferKey, refused, sendingOff } from "./paystack";
import { payrollOnItsWayKobo, transfersReady, transferState, resolveAccount, paystackBalance } from "./payroll";
import { normalizeStaff } from "./core/roles.js";
import * as L from "./core/ledger.js";
import { guessBanks } from "./core/bank-guess.js";
import { EXPENSE_CATEGORIES } from "./constants";
import {
  MIN_KOBO,
  ON_ITS_WAY,
  accountText,
  approversOf,
  canPrepare,
  evaluateTransfer,
  isOnItsWay,
  sendFee,
  sendsAlone,
} from "./core/transfers.js";
import { fmtWhen, naira } from "./format";
import { spendDivision } from "./core/spend.js";

// Sending money out of the Paystack balance: one person prepares, another approves with their second sign-in step (the CEO
// and the CFO may send their own, with their password or fingerprint as well), and only then is Paystack told, once,
// under our own reference (the record's id). "Received" is set only by Paystack.
// awaiting_approval -> sending -> pending | otp -> received | failed; received -> reversed if the bank sends it back.

const col = () => db().collection("transfers");
const REF = /^zgt-[0-9a-f]{24}$/;
export const isOurTransfer = (reference) => REF.test(String(reference || ""));
const send = (path, body) => ps(path, { method: "POST", body, key: transferKey(), timeout: 30000 });
const n = (kobo) => naira(kobo / 100);
const nameOf = (staff) => staff.name || staff.email;
export const pageOf = (id) => `/admin/money/transfer/${id}`;

/** Who works here now, how many are directors, and the spending limits: what the approval rule needs. */
export async function approvalWorld() {
  const [staff, settings] = await Promise.all([listStaff(), getSettings()]),
    people = staff.map((s) => normalizeStaff(s.uid, s, protectedUid())).filter((s) => s.active !== false);
  return {
    people,
    opts: { activeDirectors: people.filter((p) => p.director === true).length, limits: settings.spendLimits },
  };
}

export async function getTransfer(id) {
  if (!isOurTransfer(id)) return null;
  const d = await col().doc(id).get();
  return d.exists ? snap(d) : null;
}
export async function listTransfers(limit = 60) {
  return (await col().orderBy("createdMs", "desc").limit(limit).get()).docs.map(snap);
}

const payeeId = (to) => `${to.bankCode}-${to.accountNumber}`;
/** Accounts we have sent to before, latest first. */
export async function savedPayees() {
  const s = await db().collection("payees").orderBy("lastMs", "desc").limit(60).get();
  return s.docs.map(snap);
}

const WEEK = 7 * 864e5;
// A payment in one of these stands: asking for the same one again needs a yes.
const COUNTS = ["awaiting_approval", "received", ...ON_ITS_WAY];
/** The same amount to the same account in the last 7 days, or null. */
export async function findRepeat(to, amountKobo, exceptId = null) {
  const s = await col().where("payee", "==", payeeId(to)).limit(100).get();
  const t = s.docs
    .map(snap)
    .filter(
      (x) =>
        x.id !== exceptId && x.amountKobo === amountKobo && Date.now() - x.createdMs < WEEK && COUNTS.includes(x.status)
    )
    .sort((a, b) => b.createdMs - a.createdMs)[0];
  return t ? { id: t.id, number: t.number, when: fmtWhen(t.createdMs) } : null;
}

const testMode = () => modeOf(lookupKey()) === "test";
// Paystack's own example account. With a test key it can be sent to without a look-up, however often.
const TRY = { bankCode: "057", accountNumber: "1000000001" };
const LOOKUPS_USED =
  "Paystack checks only 3 real accounts a day in test mode, and today's are used. To keep testing, choose Zenith Bank and type 1000000001.";

/** The account holder's name as their bank gives it. Never taken from the person typing. */
export async function nameCheck({ accountNumber, bankCode }) {
  if (!/^\d{10}$/.test(accountNumber || "")) throw new Error("An account number has 10 digits.");
  if (!bankCode) throw new Error("Choose the bank.");
  if (testMode() && bankCode === TRY.bankCode && accountNumber === TRY.accountNumber) return "PAYSTACK TEST ACCOUNT";
  // Each transfer checks the name two or three times. A name the bank gave is kept a while, so a test key's 3 look-ups a
  // day are not gone after one transfer.
  const kept = db()
      .collection("nameChecks")
      .doc(`${testMode() ? "test" : "live"}-${bankCode}-${accountNumber}`),
    old = await kept.get().catch(() => null);
  if (old?.exists && Date.now() - old.data().at < (testMode() ? 30 * 864e5 : 15 * 60000)) return old.data().name;
  let why = "";
  try {
    const name = await resolveAccount(accountNumber, bankCode);
    if (name) {
      await kept.set({ name, at: Date.now() }).catch(() => {});
      return name;
    }
  } catch (e) {
    if (testMode() && /test mode/i.test(e.message)) throw new Error(LOOKUPS_USED);
    if (e.status === 429) throw new Error("Paystack is asked too often just now. Try again in a minute.");
    if (!refused(e)) throw new Error("Paystack did not answer. Try again in a minute.");
    if (e.status === 401 || e.status === 403)
      throw new Error("Our Paystack key may not look up accounts. Check its permissions on Paystack.");
    why = String(e.message || "");
  }
  if (/limit/i.test(why)) throw new Error(`Paystack could not look it up: ${why}`);
  throw new Error("That bank has no account with this number. Check the number and the bank.");
}

/** The banks this number most likely belongs to, best first. With a live key each is asked for the holder's name, and
 *  only the ones that know the number stay. A test key may ask only 3 a day, so there they are plain suggestions. */
export async function suggestBanks(accountNumber, banks, payees) {
  const list = guessBanks(accountNumber, banks, payees);
  if (testMode() || !list.length) return list;
  const asked = await Promise.all(
    list.map((b) =>
      resolveAccount(accountNumber, b.code).then(
        (holder) => ({ ...b, holder }),
        (e) => (refused(e) ? null : b)
      )
    )
  );
  return asked.filter((b) => b && b.holder !== "");
}

/** Everything a transfer needs, checked. `d`: what the person typed. */
async function checked(staff, d) {
  if (!canPrepare(staff)) throw Object.assign(new Error("You cannot prepare transfers."), { status: 403 });
  const amountKobo = Math.round(Number(d.amount) * 100);
  if (!(amountKobo >= MIN_KOBO)) throw new Error("The smallest amount Paystack sends is ₦100.");
  if (amountKobo > 1e12) throw new Error("That amount is too large.");
  const purpose = String(d.purpose || "").trim();
  if (purpose.length < 3) throw new Error("Write what it is for.");
  if (!EXPENSE_CATEGORIES.includes(d.category)) throw new Error("Choose what kind of spending it is.");
  const to = {
    bankCode: String(d.bankCode || ""),
    bankName: String(d.bankName || "").slice(0, 80),
    accountNumber: String(d.accountNumber || ""),
  };
  to.accountName = await nameCheck(to);
  if (!to.bankName) throw new Error("Choose the bank.");
  return { to, amountKobo, purpose: purpose.slice(0, 200), category: d.category };
}

/** Step 2, "Check and confirm": what will happen, before anything is saved. */
export async function reviewTransfer(staff, d) {
  const x = await checked(staff, d);
  const alone = sendsAlone(staff);
  const [repeat, balance, w] = await Promise.all([
    findRepeat(x.to, x.amountKobo),
    paystackBalance().catch(() => null),
    approvalWorld(),
  ]);
  const cost = sendFee(x.amountKobo),
    draft = {
      ...x,
      status: "awaiting_approval",
      preparedByUid: staff.uid,
      preparedByDirector: staff.director === true,
    };
  return {
    ...x,
    amount: x.amountKobo / 100,
    account: accountText(x.to),
    fee: cost.total / 100,
    balance: balance === null ? null : balance / 100,
    left: balance === null ? null : (balance - x.amountKobo - cost.total) / 100,
    repeat,
    approvers: approversOf(draft, w.people, w.opts).map((p) => nameOf(p)),
    alone, // no second person: "send" with a password or fingerprint
    needsSecondStep: false, // the authenticator code is for approving someone else's transfer
    ready: transfersReady(),
  };
}

const alreadyAsked = (amountKobo, when) =>
  Object.assign(new Error(`This account was already asked to be paid ${n(amountKobo)} ${when}.`), {
    code: "repeat",
    status: 409,
  });
async function notTwice(x) {
  const repeat = await findRepeat(x.to, x.amountKobo);
  if (repeat) throw alreadyAsked(x.amountKobo, repeat.when);
}

/** "Ask for approval": keeps the transfer and tells the people who can approve it. No money moves. `quiet`: the sender
 *  is about to send it themselves, so nobody is asked. */
export async function prepareTransfer(staff, d, { quiet = false } = {}) {
  const x = await checked(staff, d),
    w = await approvalWorld();
  const base = {
    ...x,
    payee: payeeId(x.to),
    status: "awaiting_approval",
    division: spendDivision(x.category),
    preparedBy: nameOf(staff),
    preparedByUid: staff.uid,
    preparedByDirector: staff.director === true,
    approvals: [],
  };
  const approvers = approversOf(base, w.people, w.opts);
  if (!approvers.length && !sendsAlone(staff))
    throw new Error(
      "Nobody else can approve this yet. Give a second person that switch under Settings, Staff and positions."
    );
  if (d.again !== true) await notTwice(x);
  const id = `zgt-${crypto.randomBytes(12).toString("hex")}`,
    now = Date.now();
  const bill = await keepBill(staff, "transfer", id, d.bill),
    number = await nextNumber("TR");
  // Two requests at the same moment both pass notTwice, before either is saved. This record, one for each account and
  // amount, is read and written together with the transfer, so only the first of them is kept.
  const ask = db().collection("transferAsks").doc(`${base.payee}-${x.amountKobo}`);
  await db().runTransaction(async (tx) => {
    const last = await tx.get(ask);
    // "This is a different payment" lets the same one through again. When it leaves at once, not within a minute: that
    // is two taps or two open pages, and nobody else looks before the money goes.
    const wait = d.again !== true ? WEEK : quiet ? 60000 : 0;
    if (last.exists && now - last.data().ms < wait) {
      const t = await tx.get(col().doc(last.data().id));
      if (t.exists && COUNTS.includes(t.data().status)) throw alreadyAsked(x.amountKobo, fmtWhen(last.data().ms));
    }
    tx.create(col().doc(id), { ...base, number, bill, createdMs: now, createdAt: FieldValue.serverTimestamp() });
    tx.set(ask, { id, ms: now });
  });
  await db()
    .collection("payees")
    .doc(base.payee)
    .set({ ...x.to, category: x.category, lastMs: now }, { merge: true });
  if (!quiet)
    await tell(
      approvers,
      `Approve ${n(x.amountKobo)} transfer`,
      `To ${x.to.accountName}, for ${x.purpose}`,
      id,
      "approval"
    );
  return { id, number, amountKobo: x.amountKobo, to: x.to.accountName, approvers: approvers.map(nameOf) };
}
const tell = (people, title, body, id, type = "money") =>
  Promise.all(people.map((p) => notifyUser(p.uid, { title, body, href: pageOf(id), type })));
const tellOwners = (t, title, body = "") =>
  tell(
    [t.preparedByUid, ...(t.approvals || []).map((a) => a.uid)]
      .filter((u, i, all) => u && all.indexOf(u) === i)
      .map((uid) => ({ uid })),
    title,
    body || `To ${t.to.accountName}, ${t.number}`,
    t.id
  );

/** Change a transfer only if it is still in one of `from`. Returns it as it now is, or null when it had moved on. */
async function move(id, from, patch, check) {
  let out = null;
  await db().runTransaction(async (tx) => {
    out = null;
    const d = await tx.get(col().doc(id));
    if (!d.exists) return;
    const t = snap(d);
    if (!from.includes(t.status)) return;
    const p = typeof patch === "function" ? patch(t) : patch;
    if (check) check(t);
    tx.update(col().doc(id), p);
    out = { ...t, ...p };
  });
  return out;
}
const GONE = "This has already been dealt with.";

export async function declineTransfer(staff, id, note = "") {
  const w = await approvalWorld();
  const t = await move(
    id,
    ["awaiting_approval"],
    (x) => ({
      status: x.preparedByUid === staff.uid ? "withdrawn" : "declined",
      declinedBy: nameOf(staff),
      declinedMs: Date.now(),
      error: String(note || "").slice(0, 300),
    }),
    (x) => {
      if (x.preparedByUid === staff.uid) return;
      const chk = evaluateTransfer({ transfer: x, actor: staff, ...w.opts });
      if (!chk.ok) throw new Error(chk.reason);
    }
  );
  if (!t) throw new Error(GONE);
  if (t.status === "declined") await tellOwners(t, `${n(t.amountKobo)} transfer was refused`, note);
  return t;
}

const NO_CODE = "Turn on your second sign-in step first, under Settings, Password and second step.";
export async function secondStep(staff, code) {
  if (!(await getSecurity(staff.uid, { strict: true }))?.enabled)
    throw Object.assign(new Error(NO_CODE), { code: "no_mfa" });
  const r = await verifyChallenge(staff.uid, { code: String(code || "").replace(/\D/g, "") });
  if (r.ok) return;
  throw Object.assign(
    new Error(
      r.locked
        ? "Too many wrong codes. Try again in 10 minutes."
        : "That code is not right. If you just used it to sign in, wait for the next one."
    ),
    { code: "bad_code" }
  );
}

async function recipientFor(t) {
  const ref = db().collection("payees").doc(t.payee),
    d = await ref.get(),
    // Test and live recipients are different at Paystack, so the code is kept with the mode of the key.
    key = `recipient_${modeOf(transferKey())}`;
  if (d.exists && d.data()[key]) return d.data()[key];
  const j = await send("/transferrecipient", {
    type: "nuban",
    name: t.to.accountName,
    account_number: t.to.accountNumber,
    bank_code: t.to.bankCode,
    currency: "NGN",
  });
  await ref.set({ [key]: j.data.recipient_code }, { merge: true });
  return j.data.recipient_code;
}

const NOW_LAST = Symbol("another approval came in first, so this is the last one");

/** Before anything is saved or a code is used up: can this amount leave now? */
async function mustAfford(amountKobo) {
  await notWhileClearing();
  if (!transfersReady()) throw new Error(sendingOff());
  const need = amountKobo + sendFee(amountKobo).total,
    bal = await paystackBalance().catch(() => {
      throw new Error("Paystack did not answer, so nothing was sent. Try again in a minute.");
    });
  if (bal < need) throw new Error(`Paystack holds ${n(bal)} and this needs ${n(need)} with the fee. Nothing was sent.`);
}

/** The CEO or CFO sends their own transfer in one go. `proof`: { idToken } or { phoneKey }. */
export async function sendTransfer(staff, d, proof) {
  if (!sendsAlone(staff))
    throw Object.assign(new Error("Another person must approve money you ask to send."), { status: 403 });
  const x = await checked(staff, d);
  if (d.again !== true) await notTwice(x);
  await mustAfford(x.amountKobo);
  await proveIdentity(staff, proof);
  const { id } = await prepareTransfer(staff, d, { quiet: true });
  try {
    return await approveTransfer(staff, id, "", { confirmed: true });
  } catch (e) {
    throw new Error(`${e.message} The transfer is saved: finish it from Money, Paystack.`);
  }
}

/** A second person says yes, or the CEO or CFO confirms their own. With the last approval the money is sent.
 *  Returns the transfer as it now is. */
export async function approveTransfer(staff, id, code, { confirmed = false, proof = {} } = {}) {
  const t = await getTransfer(id);
  if (!t) throw new Error("Transfer not found.");
  const w = await approvalWorld(),
    judge = (x) => {
      const c = evaluateTransfer({ transfer: x, actor: staff, ...w.opts });
      if (!c.ok) throw new Error(c.reason);
      return c;
    };
  const chk = judge(t);
  // What can be known beforehand is checked before the code is used up.
  if (chk.completes) await mustAfford(t.amountKobo);
  if (!confirmed) await (chk.alone ? proveIdentity(staff, proof) : secondStep(staff, code));
  const mine = {
    uid: staff.uid,
    name: nameOf(staff),
    director: staff.director === true,
    at: Date.now(),
    alone: !!chk.alone,
  };
  if (!chk.completes) {
    let one;
    try {
      one = await move(
        id,
        ["awaiting_approval"],
        (x) => ({ approvals: [...(x.approvals || []), mine] }),
        (x) => {
          if (judge(x).completes) throw NOW_LAST;
        }
      );
    } catch (e) {
      // Two people approved at the same moment: the later of the two sends the money.
      if (e !== NOW_LAST) throw e;
      return approveTransfer(staff, id, code, { confirmed: true });
    }
    if (!one) throw new Error(GONE);
    await tell(
      approversOf(one, w.people, w.opts),
      `Second approval: ${n(t.amountKobo)}`,
      `To ${t.to.accountName}`,
      id,
      "approval"
    );
    return one;
  }
  let recipient;
  try {
    recipient = await recipientFor(t);
  } catch (e) {
    console.error("transfer recipient", e.message);
    throw new Error(
      `Paystack did not accept this account, so nothing was sent. ${refused(e) ? e.message : "Try again in a minute."}`
    );
  }
  // Claimed before Paystack is called: a second tap finds it already moving, and after a crash we ask, never resend.
  const go = await move(
    id,
    ["awaiting_approval"],
    (x) => ({
      status: "sending",
      approvals: [...(x.approvals || []), mine],
      approvedBy: mine.name,
      sentMs: Date.now(),
      feeKobo: sendFee(x.amountKobo).total,
    }),
    (x) => {
      if (!judge(x).completes) throw new Error(GONE);
    }
  );
  if (!go) throw new Error(GONE);
  // Nobody approved it, so the other directors see it leave.
  if (chk.alone)
    await notifyDirectors(
      {
        title: `${mine.name} is sending ${n(go.amountKobo)}`,
        body: `To ${go.to.accountName}, for ${go.purpose}`,
        href: pageOf(id),
        type: "money",
      },
      { excludeUid: staff.uid }
    );
  try {
    const { data = {} } = await send("/transfer", {
      source: "balance",
      amount: go.amountKobo,
      recipient,
      reference: id,
      reason: go.purpose.slice(0, 100),
      currency: "NGN",
    });
    if (data.transfer_code) await col().doc(id).update({ transferCode: data.transfer_code });
    await apply(id, String(data.status || "").toLowerCase(), data);
  } catch (e) {
    console.error("transfer send", id, e.message);
    if (refused(e))
      await move(id, ["sending"], {
        status: "failed",
        closedMs: Date.now(),
        error: `Paystack refused it: ${e.message}`.slice(0, 300),
      });
    // Otherwise it stays "sending": the money may have moved, so we only ask from here on.
  }
  return getTransfer(id);
}

/** Finish a transfer that Paystack holds back for a one-time code (their "Confirm transfers before sending" setting). */
export async function finishWithCode(staff, id, otp) {
  const t = await getTransfer(id);
  if (!t || t.status !== "otp" || !t.transferCode) throw new Error(GONE);
  if (!evaluateTransfer({ transfer: { ...t, status: "awaiting_approval", approvals: [] }, actor: staff }).ok)
    throw new Error("Only a person who can approve this transfer can finish it.");
  if (!/^\d{4,8}$/.test(String(otp || ""))) throw new Error("Type the code Paystack sent.");
  try {
    const { data = {} } = await send("/transfer/finalize_transfer", {
      transfer_code: t.transferCode,
      otp: String(otp),
    });
    await apply(id, String(data.status || "pending").toLowerCase(), data);
  } catch (e) {
    throw new Error(
      refused(e)
        ? `Paystack did not accept the code: ${e.message}`
        : "Paystack did not answer. Check again in a minute."
    );
  }
  return getTransfer(id);
}

const LOST_MS = 10 * 60000;
/** Ask Paystack what became of a transfer. Never sends anything. */
export async function checkTransfer(id) {
  const t = await getTransfer(id);
  if (!t) throw new Error("Transfer not found.");
  if (!isOnItsWay(t)) return t;
  const { state, data } = await transferState(id);
  await col().doc(id).update({ checkedMs: Date.now() });
  if (state === "none") {
    // Paystack never got it. Give a request that is still on its way time to land first.
    if (Date.now() - (t.sentMs || 0) > LOST_MS)
      await move(id, ["sending"], {
        status: "failed",
        closedMs: Date.now(),
        error: "Paystack never received this, so no money moved.",
      });
  } else
    await apply(
      id,
      state === "failed" ? String(data.status).toLowerCase() : state === "moving" ? "pending" : state,
      data
    );
  return getTransfer(id);
}

const BAD = ["failed", "reversed", "abandoned", "rejected", "blocked"];
/** Write down what Paystack says, and put it in the books once. */
async function apply(id, status, data = {}) {
  if (status === "success") return received(id, data);
  if (BAD.includes(status)) return notReceived(id, status, data);
  const next = status === "otp" ? "otp" : "pending";
  return move(
    id,
    ON_ITS_WAY.filter((s) => s !== next),
    { status: next }
  );
}

async function received(id, data) {
  // Paystack's word is final, even if we had given up on it.
  const t = await move(id, [...ON_ITS_WAY, "failed"], { status: "received", receivedMs: Date.now(), error: "" });
  // Books even when it was already marked: a crash between the two must not leave them apart. Each posts only once.
  const x = t || (await getTransfer(id));
  if (!x || x.status !== "received") return x;
  if (!(await db().collection("journals").doc(`transfer-${id}`).get()).exists)
    await postOrFlag(
      {
        id: `transfer-${id}`,
        memo: `${x.to.accountName}: ${x.purpose}`,
        source: { type: "transfer", id, ref: x.number, name: x.to.accountName },
        lines: L.expensePaid({
          division: x.division || "group",
          category: x.category,
          amount: x.amountKobo,
          method: "paystack",
        }),
        by: x.approvedBy || "Paystack",
      },
      { title: `A transfer is not in the books: ${x.number}` }
    );
  const fee = Number(data?.fee_charged) || 0;
  if (fee > 0 && !(await db().collection("journals").doc(`fee-transfer-${id}`).get()).exists) {
    await postOrFlag(
      {
        id: `fee-transfer-${id}`,
        memo: `Paystack fee for ${x.number}`,
        source: { type: "paystack_fee", id },
        lines: L.paymentFee({ division: "group", amount: fee }),
        by: "Paystack",
      },
      { title: `A transfer fee is not in the books: ${x.number}` }
    );
    await col().doc(id).update({ feeKobo: fee });
  }
  if (t) await tellOwners(t, `${n(t.amountKobo)} was received`);
  return x;
}

async function notReceived(id, status, data) {
  const why = String(data?.gateway_response || data?.complete_message || data?.message || "").slice(0, 200);
  const failed = await move(id, ON_ITS_WAY, {
    status: status === "reversed" ? "reversed" : "failed",
    closedMs: Date.now(),
    error: why || "The bank did not take it. The money is in the Paystack balance.",
  });
  if (failed) return tellOwners(failed, `${n(failed.amountKobo)} was not received`, why);
  if (status !== "reversed") return null;
  // It had arrived and was already in our books, then the bank sent it back: a second entry undoes the first.
  const back = await move(id, ["received"], {
    status: "reversed",
    closedMs: Date.now(),
    error: why || "The bank sent it back.",
  });
  if (!back) return null;
  const ref = db().collection("journals").doc(`transfer-${id}`),
    first = await ref.get();
  if (first.exists) {
    await postOrFlag(
      {
        id: `reverse-transfer-${id}`,
        memo: `${back.to.accountName}: the transfer came back`,
        source: { type: "reversal", id: `transfer-${id}` },
        lines: L.reverseLines(first.data().lines),
        by: "Paystack",
      },
      { title: `A returned transfer is not in the books: ${back.number}` }
    );
    await ref.update({ reversed: true, reversedBy: "Paystack", reversedAt: FieldValue.serverTimestamp() });
  }
  return tellOwners(back, `${n(back.amountKobo)} came back`, why);
}

/** Paystack's own message about a transfer (webhook). A transfer nobody made here is shown to a person. */
export async function transferEvent(event, data) {
  const id = String(data?.reference || "");
  if (isOurTransfer(id)) {
    if (!(await getTransfer(id))) return "unknown";
    await apply(id, event.replace("transfer.", ""), data);
    return "ok";
  }
  if (event === "transfer.success")
    await flagIssue({
      id: `transfer-outside-${id || data?.id}`,
      title: "Money was sent outside the system",
      detail: `Paystack sent ${n(Number(data?.amount) || 0)} to ${data?.recipient?.name || "someone"} (${id}). It is not in the books yet.`,
    });
  return "outside";
}

/** Paystack asks this before each transfer (Transfer approval). "" (yes) only to one we approved, for the exact
 *  amount and account; otherwise the reason. */
export async function whyNotSend({ reference, amount, account }) {
  const t = await getTransfer(reference);
  if (!t) return "no such transfer";
  // Paystack may ask after it has already answered our request, so "pending" counts too.
  if (!isOnItsWay(t)) return `the transfer is ${t.status}`;
  if (t.amountKobo !== amount) return "another amount";
  return !account || account === t.to.accountNumber ? "" : "another account";
}
/** Paystack's money on its way out with its fee, in kobo: gone from their balance, not yet in our books. */
export async function onItsWayKobo() {
  const [pay, ...all] = await Promise.all([
    payrollOnItsWayKobo(),
    ...ON_ITS_WAY.map((s) => col().where("status", "==", s).limit(50).get()),
  ]);
  return all.flatMap((s) => s.docs).reduce((k, d) => k + d.data().amountKobo + (d.data().feeKobo || 0), pay);
}
export async function transfersOnTheirWay() {
  const all = await Promise.all(ON_ITS_WAY.map((s) => col().where("status", "==", s).limit(10).get()));
  return all.flatMap((s) => s.docs).map(snap);
}
export async function awaitingTransfers() {
  return (await col().where("status", "==", "awaiting_approval").limit(50).get()).docs.map(snap);
}
