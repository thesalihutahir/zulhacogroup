import { db, FieldValue } from "@/lib/firebase-admin";
import { handleTransferEvent } from "@/lib/payroll";
import { transferEvent } from "@/lib/transfers";
import { accountPayment } from "@/lib/pay-accounts";
import { settle, getAttempt } from "@/lib/payments";
import { refundProcessed, refundFailed } from "@/lib/refunds";
import { beforeFresh, clearingNow, freshStart } from "@/lib/clearing";
import { heard } from "@/lib/paystack-health";
import { postOrFlag } from "@/lib/money-issues";
import { notifyCapability } from "@/lib/notify";
import { donationReceived, paymentFee } from "@/lib/core/ledger.js";
import { askedFor, ourFee } from "@/lib/core/paystack-amount.js";
import { verifyPaystackWebhook, clientIp, PAYSTACK_IPS } from "@/lib/core/paystack-sig.js";

// Paystack calls this after payments, transfers, refunds, disputes and subscription changes.
// Set it in the Paystack dashboard (test and live separately): https://YOURDOMAIN/api/paystack/webhook
// Answers 200 quickly; a 500 makes Paystack retry (every few minutes at first, then hourly for up to 72 hours).
export async function POST(req) {
  const raw = await req.text();
  if (process.env.PAYSTACK_ENFORCE_IPS === "1" && !PAYSTACK_IPS.includes(clientIp(req.headers)))
    return new Response("forbidden", { status: 403 });
  const v = verifyPaystackWebhook({
    raw,
    signature: req.headers.get("paystack-signature"),
    legacySignature: req.headers.get("x-paystack-signature"),
    webhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET,
    secretKey: process.env.PAYSTACK_SECRET_KEY,
  });
  if (!v.ok) return new Response(v.reason, { status: 401 });
  if (await clearingNow()) return new Response("retry", { status: 503 });
  let evt;
  try {
    evt = JSON.parse(raw);
  } catch {
    return new Response("bad body", { status: 400 });
  }
  const ev = String(evt.event || ""),
    d = evt.data || {};
  await heard("notice", { mode: d.domain || null });
  try {
    if (ev.startsWith("transfer.")) {
      // A salary belongs to its pay run; everything else is a transfer made at Money > Send money (or outside).
      if ((await handleTransferEvent(ev, d)) === "unknown") await transferEvent(ev, d);
      return ok();
    }
    if (ev === "charge.success") {
      await chargeSuccess(d);
      return ok();
    }
    if (ev === "bank.transfer.rejected") {
      const a = await getAttempt(d.reference);
      if (a && a.status === "pending")
        await db()
          .collection("paymentAttempts")
          .doc(a.reference)
          .update({ status: "failed", error: "The transfer was rejected (wrong amount or expired account)." });
      return ok();
    }
    if (ev === "refund.processed") {
      await refundProcessed(d);
      return ok();
    }
    if (ev === "refund.failed") {
      if (await refundFailed(d)) {
        await notifyCapability("payments:refund", null, {
          title: "A refund failed",
          body: `Payment ${d.transaction_reference}`,
          href: "/admin/finance/payments",
          type: "alert",
        });
      }
      return ok();
    }
    if (ev.startsWith("charge.dispute.")) {
      const ref = d.transaction?.reference || d.transaction_reference || "";
      await db()
        .collection("disputes")
        .doc(String(d.id || ref || Date.now()))
        .set(
          {
            event: ev,
            reference: ref,
            status: d.status || null,
            amount: d.transaction?.amount ?? d.amount ?? null,
            dueAt: d.dueAt || d.due_at || null,
            category: d.category || null,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      await notifyCapability("payments:refund", null, {
        title: ev === "charge.dispute.resolve" ? "A payment dispute was resolved" : "A customer disputed a payment",
        body: `Payment ${ref}. Respond in the Paystack dashboard before the deadline.`,
        href: "/admin/finance/payments",
        type: "alert",
      });
      return ok();
    }
    if (
      ["subscription.create", "subscription.disable", "subscription.not_renew", "invoice.payment_failed"].includes(ev)
    ) {
      const code = d.subscription_code || d.subscription?.subscription_code;
      if (code)
        await db()
          .collection("subscriptions")
          .doc(code)
          .set(
            {
              code,
              email: d.customer?.email || null,
              plan: d.plan?.plan_code || null,
              amount: d.amount ?? d.plan?.amount ?? null,
              status:
                ev === "subscription.create"
                  ? "active"
                  : ev === "invoice.payment_failed"
                    ? "payment_failed"
                    : "cancelled",
              nextPaymentDate: d.next_payment_date || null,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
      if (ev === "invoice.payment_failed")
        await notifyCapability("donations:manage", "aid", {
          title: "A monthly donation payment failed",
          body: d.customer?.email || "",
          href: "/admin/donations",
          type: "info",
        });
      return ok();
    }
  } catch (e) {
    console.error("paystack webhook", ev, e.message);
    return new Response("retry", { status: 500 });
  }
  return ok();
}
const ok = () => new Response("ok");

async function chargeSuccess(d) {
  if (d.channel === "dedicated_nuban") return accountPayment(d, "webhook");
  const ref = String(d.reference || "");
  const r = await settle(ref, d, "webhook");
  if (r !== "unknown" || beforeFresh(d, await freshStart())) return;
  // A monthly donation renewing: Paystack creates the reference, so record it as a new donation.
  if (d.plan?.plan_code || d.subscription) {
    const id = `ZGR-${ref}`,
      ex = await db().collection("donations").doc(id).get();
    if (ex.exists) return;
    // Books first: the entry can only be posted once, so a repeat after a crash finishes the job instead of skipping it.
    await postOrFlag(
      {
        id: `donation-${ref}`,
        memo: `Monthly donation ${ref}`,
        source: { type: "donation", id, ref },
        lines: donationReceived({ amount: askedFor(d) }),
        by: "Paystack",
      },
      { title: `A monthly donation is not in the books: ${ref}`, division: "aid" }
    );
    if (ourFee(d) > 0)
      await postOrFlag(
        {
          id: `fee-${ref}`,
          memo: `Paystack fee ${ref}`,
          source: { type: "paystack_fee", id: ref },
          lines: paymentFee({ division: "aid", amount: ourFee(d) }),
          by: "Paystack",
        },
        { title: `Paystack fee not in the books: ${ref}`, division: "aid" }
      );
    await db()
      .collection("donations")
      .doc(id)
      .set({
        reference: ref,
        amount: askedFor(d) / 100,
        email: (d.customer?.email || "").toLowerCase(),
        name: null,
        anonymous: true,
        fund: "General",
        recurring: "monthly",
        renewal: true,
        status: "success",
        channel: d.channel || "card",
        createdAt: FieldValue.serverTimestamp(),
        paidAt: FieldValue.serverTimestamp(),
      });
  }
}
