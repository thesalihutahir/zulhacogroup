import "server-only";
import { db } from "./firebase-admin";
import { checkTransfers, inFlight, transfersReady } from "./payroll";
import { checkTransfer, transfersOnTheirWay } from "./transfers";
import { checkRefund } from "./refunds";
import { openIssues, retryIssue } from "./money-issues";
import { paystackOn } from "./paystack";

// Regular check on money we have no final answer for, in case a Paystack message never reached us.
// It only asks and records; it never sends money. Small batches keep one run within the host's limits.
export async function checkMoney() {
  const out = { transfers: 0, refunds: 0, posted: 0 };
  if (transfersReady()) {
    const runs = await db().collection("payrollRuns").where("status", "==", "paying").limit(3).get();
    for (const d of runs.docs)
      if ((d.data().lines || []).some(inFlight)) {
        await checkTransfers(d.id).catch((e) => console.error("transfer check", d.id, e.message));
        out.transfers++;
      }
  }
  if (transfersReady())
    for (const t of (await transfersOnTheirWay()).slice(0, 8)) {
      await checkTransfer(t.id).catch((e) => console.error("transfer check", t.id, e.message));
      out.transfers++;
    }
  if (paystackOn())
    for (const st of ["sending", "unconfirmed", "pending"]) {
      const s = await db().collection("refunds").where("status", "==", st).limit(5).get();
      for (const d of s.docs) {
        await checkRefund(d.id).catch((e) => console.error("refund check", d.id, e.message));
        out.refunds++;
      }
    }
  for (const i of (await openIssues()).filter((x) => x.journal).slice(0, 5))
    await retryIssue(i.id, "Automatic retry").then(
      () => out.posted++,
      () => {}
    );
  return out;
}
