import crypto from "crypto";
import { db } from "@/lib/firebase-admin";
import { isOurTransfer, maySend } from "@/lib/transfers";
import { approvalToken } from "@/lib/transfers-page";
import { clientIp, PAYSTACK_IPS } from "@/lib/core/paystack-sig.js";

// Transfer approval URL. Paystack asks this before sending any transfer; we answer 200 (approve) or 400 (reject).
// Approve only transfers a second person approved here, and payroll transfers from a pay run that was approved and
// released, each for the exact amount. The full address to give Paystack is shown at Money > Send money > Set up.
// Must answer within a few seconds, so it only does direct lookups.
const reject = () => new Response("{}", { status: 400, headers: { "content-type": "application/json" } });
const approve = () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
const same = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export async function POST(req) {
  if (!same(new URL(req.url).searchParams.get("token") || "", approvalToken())) return reject();
  if (process.env.PAYSTACK_ENFORCE_IPS === "1" && !PAYSTACK_IPS.includes(clientIp(req.headers))) return reject();
  let b;
  try {
    b = await req.json();
  } catch {
    return reject();
  }
  const list = Array.isArray(b?.transfers) ? b.transfers : [b];
  if (!list.length || list.length > 100) return reject();
  for (const t of list) {
    const ref = String(t?.reference || ""),
      amount = Number(t?.amount);
    if (isOurTransfer(ref)) {
      if (!(await maySend(t))) return reject();
      continue;
    }
    if (!ref.startsWith("zgp-") || !amount) return reject();
    const m = await db().collection("payrollTransfers").doc(ref).get();
    if (!m.exists || Number(m.data().amount) !== amount) return reject();
    const run = await db().collection("payrollRuns").doc(m.data().runId).get();
    if (!run.exists || !["paying", "approved"].includes(run.data().status)) return reject();
    const line = (run.data().lines || []).find((l) => l.uid === m.data().uid);
    if (!line || line.transferRef !== ref || !["sending", "queued"].includes(line.payStatus)) return reject();
  }
  return approve();
}
