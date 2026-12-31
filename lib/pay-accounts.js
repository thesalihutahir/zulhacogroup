import "server-only";
import crypto from "crypto";
import { db, snap } from "./firebase-admin";
import { modeOf, ps, paymentsKey, paystackEmail } from "./paystack";
import { beforeFresh, freshStart } from "./clearing";
import { createAttempt, getAttempt, settle } from "./payments";
import { outstandingMinor } from "./core/invoice.js";
import { matchInvoice, ngPhone, receivingAccount, splitName } from "./core/pay-account.js";
import { notifyCapability } from "./notify";
import { naira } from "./format";

// A customer's own account number at Paystack's partner bank. They transfer to it from any bank app and Paystack tells
// us, so the invoice is marked paid without anyone checking a statement. Paystack takes 1%, at most ₦300, and always
// from us: `amount` is what the customer sent. One number per customer (Paystack allows 1,000 to start with), made only
// when they ask for it. Records live in `payAccounts`, with test and live numbers kept apart.

const mode = () => modeOf(paymentsKey()) || "live";
const BANK = { test: "test-bank", live: "titan-paystack" };
const refFor = (email) =>
  db()
    .collection("payAccounts")
    .doc(`${mode()}-${crypto.createHash("sha256").update(email).digest("hex").slice(0, 40)}`);
const shown = (a) => ({ accountNumber: a.accountNumber, accountName: a.accountName, bank: a.bank });

/** This customer's number, made the first time. `pay` comes from resolvePayable() and is remembered as what they
 *  are about to pay. Throws when Paystack will not give one. */
export async function accountFor(pay) {
  const email = String(pay.email).trim().toLowerCase(),
    ref = refFor(email),
    wants = { invoiceId: pay.id, at: Date.now() },
    had = await ref.get();
  if (had.exists && had.data().accountNumber) {
    await ref.update({ wants });
    return shown(had.data());
  }
  const phone = ngPhone(pay.phone);
  if (!phone) throw Object.assign(new Error("No Nigerian phone number"), { code: "phone" });
  const { first, last } = splitName(pay.name),
    person = { first_name: first, last_name: last, phone };
  const c = (await ps("/customer", { method: "POST", body: { email: paystackEmail(email), ...person } })).data;
  const a = (
    await ps("/dedicated_account", {
      method: "POST",
      body: { customer: c.customer_code, preferred_bank: BANK[mode()], ...person },
    })
  ).data;
  if (!a?.account_number) throw new Error("Paystack sent no account number");
  const rec = {
    email,
    mode: mode(),
    customerId: c.id,
    customerCode: c.customer_code,
    accountNumber: String(a.account_number),
    accountName: a.account_name || "",
    bank: a.bank?.name || "",
    wants,
    createdMs: Date.now(),
  };
  await ref.set(rec);
  return shown(rec);
}

const openInvoices = async (email) => {
  const s = await db().collection("invoices").where("customerEmail", "==", email).get();
  return s.docs.map(snap).filter((i) => ["issued", "part_paid"].includes(i.status) && outstandingMinor(i) > 0);
};

/**
 * Money arrived in a customer's own account number. `d` is Paystack's transaction. Records it once, however often it is
 * reported. Returns settle()'s answer, "review" when a person must place it, or "unknown" when it is not such a transfer.
 */
export async function accountPayment(d, source = "webhook") {
  const number = receivingAccount(d),
    reference = String(d?.reference || "");
  if (!number || !reference || d.status !== "success") return "unknown";
  const again = await getAttempt(reference);
  if (again) return again.status === "pending" ? settle(reference, d, source) : "duplicate";
  if (beforeFresh(d, await freshStart())) return "unknown";
  const amountKobo = Number(d.amount) || 0;
  const s = await db().collection("payAccounts").where("accountNumber", "==", number).get(),
    acc = s.docs.map(snap).find((a) => a.mode === mode());
  // Our test site and the live site share Paystack's test mode, so a test number we do not know belongs to the other one.
  if (!acc && mode() === "test") return "unknown";
  const open = acc ? await openInvoices(acc.email) : [];
  if (acc?.wants?.invoiceId && !open.some((i) => i.id === acc.wants.invoiceId)) {
    // An older invoice may hold the address in another letter case: fetch the one they asked to pay directly.
    const w = await db().collection("invoices").doc(acc.wants.invoiceId).get();
    if (w.exists && ["issued", "part_paid"].includes(w.data().status) && outstandingMinor(w.data()) > 0)
      open.push(snap(w));
  }
  const m = matchInvoice(
      amountKobo,
      open.map((i) => ({ id: i.id, owed: outstandingMinor(i) })),
      acc?.wants?.invoiceId
    ),
    inv = open.find((i) => i.id === m.id);
  const made = await createAttempt({
    reference,
    kind: "invoice",
    targetId: inv?.id || null,
    number: inv?.number || null,
    division: inv?.division,
    amountKobo: amountKobo - (m.extra || 0),
    email: acc?.email || d.customer?.email || null,
    name: inv?.customer?.name || [d.customer?.first_name, d.customer?.last_name].filter(Boolean).join(" ") || null,
    method: "account",
    part: !!m.part,
    extraKobo: m.extra || 0,
  });
  if (!made) return "duplicate"; // reported twice at the same moment: the other one is recording it
  if (m.why) {
    const sent = naira(amountKobo / 100);
    const error = !acc
      ? `${sent} came into account number ${number}, which we do not have on record.`
      : m.why === "several"
        ? `They sent ${sent}, which fits none of their open invoices exactly.`
        : `They sent ${sent} but have no invoice waiting to be paid.`;
    await db()
      .collection("paymentAttempts")
      .doc(reference)
      .update({
        status: "needs_review",
        error,
        channel: d.channel,
        feesKobo: Number(d.fees) || 0,
      });
    await notifyCapability("payments:record", null, {
      title: `Transfer received but not applied: ${acc?.email || number}`,
      body: error,
      href: "/admin/finance/payments",
      type: "alert",
    });
    return "review";
  }
  const r = await settle(reference, d, source);
  if (m.part && r === "ok")
    await notifyCapability("payments:view", inv.division, {
      title: `Part payment on ${inv.number}`,
      body: `They sent ${naira(amountKobo / 100)} of ${naira(outstandingMinor(inv) / 100)}. The rest is still owed.`,
      href: "/admin/finance/payments",
      type: "money",
    });
  return r;
}

const record = async (list, source) => {
  let n = 0;
  for (const d of (list || []).filter((t) => receivingAccount(t)).reverse())
    if (
      !["duplicate", "unknown"].includes(
        await accountPayment(d, source).catch(
          (e) => (console.error("account payment", d.reference, e.message), "unknown")
        )
      )
    )
      n++;
  return n;
};

/** Ask Paystack about one customer's transfers, at most twice a minute, in case its message has not reached us. */
export async function lookForTransfer(email) {
  const ref = refFor(String(email).trim().toLowerCase()),
    d = await ref.get();
  if (!d.exists || Date.now() - (d.data().lookedMs || 0) < 30000) return;
  await ref.update({ lookedMs: Date.now() });
  const j = await ps(`/transaction?customer=${d.data().customerId}&status=success&perPage=10`);
  await record(j.data, "verify");
}

/** The regular check for transfers whose message never reached us: the last 3 hours, and once an hour the last 3 days. */
export async function sweepTransfers(now = Date.now()) {
  if ((await db().collection("payAccounts").limit(1).get()).empty) return 0;
  const hours = new Date(now).getUTCMinutes() < 5 ? 72 : 3,
    from = new Date(now - hours * 3600000).toISOString();
  const j = await ps(`/transaction?status=success&perPage=100&from=${encodeURIComponent(from)}`);
  return record(j.data, "check");
}

/** What the waiting payment page needs: has a transfer for this invoice come in since the customer opened it? */
export async function transferStatus(inv, email, since) {
  const find = async () => {
    const s = await db().collection("paymentAttempts").where("targetId", "==", inv.id).get();
    return s.docs
      .map((d) => d.data())
      .filter((a) => a.method === "account" && a.createdMs >= since)
      .sort((a, b) => b.createdMs - a.createdMs)[0];
  };
  let a = await find();
  if (!a) {
    await lookForTransfer(email).catch((e) => console.error("transfer look", e.message));
    a = await find();
  }
  return a ? { status: a.status, amountKobo: a.amountKobo, part: !!a.part } : { status: "pending" };
}
