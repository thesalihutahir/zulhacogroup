import { koboText } from "./format";
import "server-only";
import { db, FieldValue } from "./firebase-admin";
import site from "./site.json";
import { safePaystackEmail } from "./core/pay-email.js";

// One place for every Paystack call. Payments use PAYSTACK_SECRET_KEY (a restricted rk_ key with only the
// transaction, charge, customer, plan, subscription, refund and dispute scopes is best). Sending money out needs
// PAYSTACK_TRANSFER_KEY and never falls back to the payments key: without it, transfers are off.
// Looking up banks, account names and the balance moves nothing, so either key will do.
export const paymentsKey = () => process.env.PAYSTACK_SECRET_KEY || "";
export const transferKey = () => process.env.PAYSTACK_TRANSFER_KEY || "";
export const lookupKey = () => transferKey() || paymentsKey();
export const paystackOn = () => !!paymentsKey();
/** "test", "live", or null without a key. Plans, saved cards, recipients and account numbers made with one kind of
 *  key do not exist for the other, so each is remembered together with this. */
export const modeOf = (key) => (!key ? null : /^[rs]k_test_/.test(key) ? "test" : "live");
export const paystackMode = () => modeOf(paymentsKey());
/** Why nothing can be sent now. */
export const sendingOff = () =>
  keysDiffer()
    ? "Sending money is switched off: one Paystack key is for tests and the other for real money. Both must be the same kind."
    : "Sending money is switched off: the separate Paystack transfer key has not been added.";
/** One key is for real money and the other for tests: nothing may be sent until they match. */
export const keysDiffer = () => !!transferKey() && !!paymentsKey() && modeOf(transferKey()) !== paystackMode();

export const paystackEmail = (email) => safePaystackEmail(email, site.company.email);

export async function ps(path, { method = "GET", body, key = paymentsKey(), timeout = 15000 } = {}) {
  const ctl = new AbortController(),
    t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(`https://api.paystack.co${path}`, {
      method,
      signal: ctl.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.status === false) {
      const e = new Error(j.message || `Paystack error ${r.status}`);
      e.status = r.status;
      throw e;
    }
    return j;
  } finally {
    clearTimeout(t);
  }
}

/** Division payment routing. Off until the settings switch is on and a subaccount code is saved for the division. */
export function splitFor(division, settings) {
  const p = settings?.payments || {};
  const code = p.subaccounts?.[division];
  if (!p.useSubaccounts || !code || !/^ACCT_[a-z0-9]+$/i.test(code)) return {};
  return { subaccount: code, bearer: p.feeBearer === "subaccount" ? "subaccount" : "account" };
}

/** Start a card payment for the Paystack popup. Returns the access code the browser resumes. */
export async function initializeCard({
  email,
  amountKobo,
  reference,
  metadata,
  split = {},
  plan,
  channels = ["card"],
}) {
  const j = await ps("/transaction/initialize", {
    method: "POST",
    body: {
      email,
      amount: amountKobo,
      reference,
      currency: "NGN",
      channels,
      metadata,
      ...(plan ? { plan } : {}),
      ...split,
    },
  });
  return { accessCode: j.data.access_code, url: j.data.authorization_url, reference: j.data.reference };
}
/** Pay with Transfer: a one-time account number that expires (15 minutes to 8 hours). */
export async function chargeBankTransfer({ email, amountKobo, reference, metadata, split = {}, minutes = 60 }) {
  const expires = new Date(Date.now() + Math.max(15, Math.min(480, minutes)) * 60000).toISOString();
  const j = await ps("/charge", {
    method: "POST",
    body: { email, amount: amountKobo, reference, metadata, bank_transfer: { account_expires_at: expires }, ...split },
  });
  const d = j.data || {};
  return {
    status: d.status,
    reference: d.reference || reference,
    accountNumber: d.account_number,
    accountName: d.account_name,
    bank: d.bank?.name || "",
    expiresAt: d.account_expires_at || expires,
    text: d.display_text || "",
  };
}
/** USSD (GTBank *737#). */
export async function chargeUssd({ email, amountKobo, reference, metadata, split = {}, type = "737" }) {
  const j = await ps("/charge", {
    method: "POST",
    body: { email, amount: amountKobo, reference, metadata, ussd: { type }, ...split },
  });
  const d = j.data || {};
  return { status: d.status, reference: d.reference || reference, code: d.ussd_code || "", text: d.display_text || "" };
}
/** Charge a card the customer saved earlier (they are signed in and chose it). */
export async function chargeSavedCard({ email, amountKobo, reference, authorizationCode, metadata, split = {} }) {
  const j = await ps("/transaction/charge_authorization", {
    method: "POST",
    body: { email, amount: amountKobo, reference, authorization_code: authorizationCode, metadata, ...split },
  });
  return j.data || {};
}
export async function verifyTransaction(reference) {
  return (await ps(`/transaction/verify/${encodeURIComponent(reference)}`)).data || {};
}
/** Ask for a refund. `refundReference` is ours, so the refund can be looked up if Paystack's answer never arrives. */
export async function refund({ reference, amountKobo, note, refundReference }) {
  return (
    (
      await ps("/refund", {
        method: "POST",
        body: {
          transaction: reference,
          ...(amountKobo ? { amount: amountKobo } : {}),
          ...(refundReference ? { reference: refundReference } : {}),
          merchant_note: note,
        },
      })
    ).data || {}
  );
}
/** The refund we asked for under our own reference, or null if Paystack has no record of it. */
export async function findRefund(refundReference) {
  const j = await ps(`/refund?reference=${encodeURIComponent(refundReference)}`);
  return (j.data || []).find((r) => r.reference === refundReference) || null;
}
/** Did Paystack clearly say no? A timeout or a server error is not an answer: the money may still have moved. */
export const refused = (e) => e?.status >= 400 && e.status < 500 && ![408, 409, 429].includes(e.status);

/** A monthly (or other) plan for a fixed amount, created once and remembered. */
export async function planFor(amountKobo, interval = "monthly") {
  const id = `${paystackMode()}-${interval}-${amountKobo}`,
    ref = db().collection("paystackPlans").doc(id),
    d = await ref.get();
  if (d.exists) return d.data().code;
  const j = await ps("/plan", {
    method: "POST",
    body: {
      name: `Zulhaco Aid ${interval} ${koboText(amountKobo)}`,
      amount: amountKobo,
      interval,
      currency: "NGN",
    },
  });
  await ref.set({ code: j.data.plan_code, amount: amountKobo, interval, createdAt: FieldValue.serverTimestamp() });
  return j.data.plan_code;
}
export async function subscriptionManageLink(code) {
  return (await ps(`/subscription/${encodeURIComponent(code)}/manage/link`)).data?.link || null;
}
