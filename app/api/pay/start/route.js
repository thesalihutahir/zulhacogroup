import { z } from "zod";
import { db } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, sameOrigin } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { resolvePayable } from "@/lib/payable";
import { accountFor } from "@/lib/pay-accounts";
import { ownAccountOn, windowMethods } from "@/lib/core/pay-methods.js";
import { createAttempt, heldPayment, savedCards, settle } from "@/lib/payments";
import {
  paystackOn,
  splitFor,
  initializeCard,
  chargeBankTransfer,
  chargeUssd,
  chargeSavedCard,
  planFor,
  paystackEmail,
} from "@/lib/paystack";

const schema = z.object({
  kind: z.enum(["invoice", "donation"]),
  number: z.string().max(40).optional(),
  id: z.string().max(80).optional(),
  k: z.string().max(200).optional(),
  method: z.enum(["account", "online", "transfer", "ussd", "card", "saved"]),
  saveCard: z.boolean().optional(),
  card: z.string().max(200).optional(),
});
// The names Paystack's own window uses for each way of paying that is switched on in Settings.
const CHANNEL = { card: "card", transfer: "bank_transfer", ussd: "ussd" };

/** Start a payment. "online" (and "card" for monthly gifts) opens Paystack's secure window; "saved" charges a kept card. */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "paystart", 12, 10 * 60000)) return bad("Too many attempts. Please wait a few minutes.", 429);
  if (!paystackOn())
    return bad("Online payment is not available yet. Please use the bank details on your invoice.", 503);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Choose how you would like to pay.");
  const b = p.data,
    settings = await getSettings(),
    methods = windowMethods(settings, b.kind),
    own = ownAccountOn(settings, b.kind);
  const channels = Object.keys(CHANNEL)
    .filter((m) => methods[m])
    .map((m) => CHANNEL[m]);
  if (
    b.method === "account"
      ? !own
      : b.method === "online"
        ? !channels.length
        : b.method !== "saved" && !methods[b.method]
  )
    return bad("That payment option is not available right now.");
  const pay = await resolvePayable(req, b);
  if (pay.error) return bad(pay.error, pay.status);
  if (pay.recurring && b.method !== "card") return bad("Monthly giving is set up with a card.");

  if (await heldPayment(pay.id))
    return bad(
      "We already received a payment for this and are checking it. Please do not pay again; we will confirm shortly.",
      409
    );

  if (b.method === "account") {
    try {
      return json({ method: "account", amountKobo: pay.amountKobo, since: Date.now(), ...(await accountFor(pay)) });
    } catch (e) {
      console.error("pay account", e.status || "", e.message);
      return bad("We could not make an account number for you just now. Please choose another way to pay.", 502);
    }
  }

  const split = pay.kind === "invoice" ? splitFor(pay.division, settings) : splitFor("aid", settings);
  const metadata = {
    kind: pay.kind,
    number: pay.number,
    custom_fields: [{ display_name: "For", variable_name: "for", value: pay.label }],
  };
  const reference = await createAttempt({
    kind: pay.kind,
    targetId: pay.id,
    number: pay.number,
    division: pay.division,
    amountKobo: pay.amountKobo,
    email: pay.email,
    name: pay.name,
    method: b.method,
    recurring: pay.recurring,
  });
  const base = { email: paystackEmail(pay.email), amountKobo: pay.amountKobo, reference, metadata, split };
  try {
    if (b.method === "transfer") {
      const t = await chargeBankTransfer({ ...base, minutes: 60 });
      return json({
        reference,
        method: "transfer",
        amountKobo: pay.amountKobo,
        accountNumber: t.accountNumber,
        accountName: t.accountName,
        bank: t.bank,
        expiresAt: t.expiresAt,
      });
    }
    if (b.method === "ussd") {
      const u = await chargeUssd(base);
      return json({ reference, method: "ussd", amountKobo: pay.amountKobo, code: u.code });
    }
    if (b.method === "saved") {
      if (!pay.signedInEmail) return bad("Sign in to your account to use a saved card.", 403);
      const card = (await savedCards(pay.signedInEmail)).find((c) => c.signature === b.card);
      if (!card) return bad("That card is no longer saved.", 404);
      const d = await chargeSavedCard({ ...base, authorizationCode: card.code });
      if (d.status !== "success") return json({ reference, method: "saved", status: d.status || "pending" });
      // The card has been charged. If recording it stumbles, say "pending": the page keeps asking and finishes it.
      const r = await settle(reference, d, "charge").catch(() => "pending");
      return json({ reference, method: "saved", status: ["ok", "duplicate"].includes(r) ? "success" : "pending" });
    }
    // card: Paystack popup. Remember the customer's choice to save the card (signed-in customers only).
    if (b.saveCard && pay.signedInEmail)
      await db().collection("paymentAttempts").doc(reference).update({ saveCard: true });
    const plan = pay.recurring ? await planFor(pay.amountKobo, pay.recurring) : null;
    const c = await initializeCard({ ...base, plan, channels: b.method === "online" ? channels : ["card"] });
    return json({ reference, method: b.method, accessCode: c.accessCode });
  } catch (e) {
    await db()
      .collection("paymentAttempts")
      .doc(reference)
      .update({ status: "failed", error: String(e.message).slice(0, 200) });
    console.error("pay start", b.method, e.status, e.message);
    const msg =
      /transfer|bank_transfer/i.test(e.message) && b.method === "transfer"
        ? "Pay with transfer is not switched on for this account yet. Please choose another option."
        : /email/i.test(e.message)
          ? "Our payment partner did not accept the email address on this invoice. Please pay into the bank account on your invoice, or contact us to update it."
          : "Could not start the payment. Please try again or choose another option.";
    return bad(msg, 502);
  }
}
