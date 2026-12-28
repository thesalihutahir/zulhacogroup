import crypto from "crypto";
import { db } from "@/lib/firebase-admin";
import { isOurTransfer, whyNotSend } from "@/lib/transfers";
import { approvalToken } from "@/lib/transfers-page";
import { modeOf, transferKey } from "@/lib/paystack";
import { heard } from "@/lib/paystack-health";
import { askedTransfers, shapeOf } from "@/lib/core/transfer-approval.js";
import { clientIp, PAYSTACK_IPS, verifyPaystackWebhook } from "@/lib/core/paystack-sig.js";

// Transfer approval URL. Paystack asks this before sending any transfer; we answer 200 (approve) or 400 (reject).
// Approve only transfers that were approved here, and payroll transfers from a pay run that was approved and
// released, each for the exact amount. The full address to give Paystack is shown at Money > Send money > Set up.
// Must answer within a few seconds, so it only does direct lookups. Each "no" says why in the log.
const answer = (status) => new Response("{}", { status, headers: { "content-type": "application/json" } });
const same = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Paystack proves itself with the secret part of the address, or by signing its message like its other notices. */
function fromPaystack(req, raw) {
  if (same(new URL(req.url).searchParams.get("token") || "", approvalToken())) return true;
  const signature = req.headers.get("paystack-signature"),
    legacySignature = req.headers.get("x-paystack-signature"),
    webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
  return [process.env.PAYSTACK_SECRET_KEY, process.env.PAYSTACK_TRANSFER_KEY].some(
    (secretKey) => verifyPaystackWebhook({ raw, signature, legacySignature, webhookSecret, secretKey }).ok
  );
}

/** Why this salary may not leave, or "" when it may. */
async function whyNotPay({ reference, amount }) {
  const m = await db().collection("payrollTransfers").doc(reference).get();
  if (!m.exists) return "no such salary";
  if (!amount || Number(m.data().amount) !== amount) return "another amount";
  const run = await db().collection("payrollRuns").doc(m.data().runId).get();
  if (!run.exists || !["paying", "approved"].includes(run.data().status)) return "the pay run is not approved";
  const line = (run.data().lines || []).find((l) => l.uid === m.data().uid);
  if (!line || line.transferRef !== reference || !["sending", "queued"].includes(line.payStatus))
    return "this salary is not being sent";
  return "";
}

export async function POST(req) {
  const raw = await req.text();
  const reject = (why, shape = "") => {
    console.error("transfer approval refused:", why, shape);
    return answer(400);
  };
  // A stranger's knock is logged but never saved, so nobody can fill the set-up page with noise.
  if (!fromPaystack(req, raw)) return reject("neither the address nor the signature is right");
  if (process.env.PAYSTACK_ENFORCE_IPS === "1" && !PAYSTACK_IPS.includes(clientIp(req.headers)))
    return reject("not one of Paystack's addresses");
  let b;
  try {
    b = JSON.parse(raw);
  } catch {
    return reject("the message is not JSON");
  }
  const no = async (why) => {
    await heard("question", { ok: false, why, mode: modeOf(transferKey()) });
    return reject(why, shapeOf(b));
  };
  const list = askedTransfers(b);
  if (!list.length || list.length > 100) return no("no transfer could be read from the message");
  for (const t of list) {
    const why = isOurTransfer(t.reference)
      ? await whyNotSend(t)
      : t.reference.startsWith("zgp-")
        ? await whyNotPay(t)
        : "not made by this website";
    if (why) return no(why);
  }
  await heard("question", { ok: true, mode: modeOf(transferKey()) });
  return answer(200);
}
