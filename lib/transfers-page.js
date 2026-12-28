import "server-only";
import crypto from "crypto";
import { can } from "@/lib/rbac";
import { requireSecret } from "./core/secrets.js";
import { canPrepare, sendsAlone, transferView, sentRow } from "./core/transfers.js";
import { spendLabel } from "./core/spend.js";
import { EXPENSE_CATEGORIES } from "./constants";
import { siteUrl } from "./api";
import { liveBalance } from "./paystack-page";
import { paystackMode } from "./paystack";
import { paystackChecks } from "./paystack-checks";
import { listBanks, paystackBalance, paystackReady, transfersReady } from "./payroll";
import { getSecurity } from "./mfa";
import {
  approvalWorld,
  checkTransfer,
  findRepeat,
  getTransfer,
  listTransfers,
  savedPayees,
  suggestBanks,
} from "./transfers";

// The Send money screens (approved 27 Dec 2026), for the website and the app.

/** People who prepare, approve or read the whole ledger see transfers. */
export const seesTransfers = (staff) =>
  canPrepare(staff) || can(staff, "finance:expenses_approve", "group") || can(staff, "finance:ledger_view", "group");
export const seesTransfer = (staff, t) => seesTransfers(staff) || t.preparedByUid === staff.uid;

let banks = null;
export async function bankList() {
  if (!paystackReady()) return [];
  if (!banks || Date.now() - banks.at > 864e5) banks = { at: Date.now(), list: await listBanks() };
  return banks.list;
}

/** Banks an account number may belong to: { code, name, holder? }. */
export const banksFor = async (accountNumber) =>
  suggestBanks(accountNumber, await bankList().catch(() => []), await savedPayees());

/** The form: saved accounts, banks, the kinds of spending and what Paystack holds. null: may not prepare transfers. */
export async function loadSend(staff, again = "") {
  if (!canPrepare(staff)) return null;
  const [payees, list, balance, old] = await Promise.all([
    savedPayees(),
    bankList().catch(() => null),
    liveBalance(),
    again ? getTransfer(again) : null,
  ]);
  return {
    ready: transfersReady(),
    canSetUp: can(staff, "settings:business"),
    alone: sendsAlone(staff),
    email: staff.email,
    test: paystackMode() === "test",
    balance: balance && !balance.error ? balance.amount : null,
    banksFailed: list === null,
    banks: list || [],
    payees: payees.map((p) => ({
      id: p.id,
      name: p.accountName,
      bankCode: p.bankCode,
      bankName: p.bankName,
      accountNumber: p.accountNumber,
      category: p.category || "",
    })),
    kinds: EXPENSE_CATEGORIES.map((c) => ({ value: c, label: spendLabel(c) })),
    again: old && {
      bankCode: old.to.bankCode,
      accountNumber: old.to.accountNumber,
      amount: old.amountKobo / 100,
      purpose: old.purpose,
      category: old.category,
    },
  };
}

/** One transfer: approve it, or follow it. null: not found or not for this person. */
export async function loadTransfer(staff, id) {
  let t = await getTransfer(id);
  if (!t || !seesTransfer(staff, t)) return null;
  // Opening the page asks Paystack again, at most every 20 seconds.
  if (
    ["sending", "pending"].includes(t.status) &&
    Date.now() - (t.checkedMs || t.sentMs || 0) > 20000 &&
    transfersReady()
  )
    t = await checkTransfer(id).catch(() => t);
  const waits = t.status === "awaiting_approval";
  const [w, balance, repeat, sec] = await Promise.all([
    approvalWorld(),
    waits ? paystackBalance().catch(() => null) : null,
    waits ? findRepeat(t.to, t.amountKobo, t.id) : null,
    waits ? getSecurity(staff.uid) : null,
  ]);
  const view = transferView(t, { actor: staff, ...w.opts, balance, repeat });
  return {
    ...view,
    needsSecondStep: waits && !view.alone && !sec?.enabled,
    ready: transfersReady(),
    email: staff.email,
    // Proof of payment, once the bank has the money.
    slip: t.status === "received" ? `/api/papers/transfer/${t.id}` : null,
  };
}

/** Our own transfers as rows, newest first. */
export async function sentRows(staff) {
  return seesTransfers(staff) ? (await listTransfers()).map(sentRow) : [];
}

/** The secret part of the address Paystack asks before it sends anything. */
export const approvalToken = () =>
  process.env.PAYSTACK_APPROVAL_TOKEN ||
  crypto
    .createHmac("sha256", requireSecret("LINK_SECRET"))
    .update("paystack-transfer-approval")
    .digest("hex")
    .slice(0, 40);

/** What must be done on Paystack before money can be sent, and what already works. null: not for this person. */
export async function loadSendSetup(staff) {
  if (!can(staff, "settings:business")) return null;
  return {
    ready: transfersReady(),
    mode: paystackMode(),
    approvalUrl: `${siteUrl()}/api/paystack/transfer-approval?token=${approvalToken()}`,
    webhookUrl: `${siteUrl()}/api/paystack/webhook`,
    checks: await paystackChecks(),
  };
}
