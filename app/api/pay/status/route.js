import { json, bad, limited } from "@/lib/api";
import { invoiceFor } from "@/lib/payable";
import { transferStatus } from "@/lib/pay-accounts";
import { checkAttempt } from "@/lib/payments";

/** The payment page asks this every few seconds until the money arrives. Only says pending / success / failed. */
export async function GET(req) {
  if (await limited(req, "paystatus", 60, 5 * 60000, { shared: false })) return bad("Too many checks.", 429);
  const q = new URL(req.url).searchParams;
  // Waiting for a transfer to the customer's own account number: there is no reference until the money arrives.
  if (q.get("invoice")) {
    const { inv, r, error, status } = await invoiceFor(req, q.get("invoice"), q.get("k"));
    if (error) return bad(error, status);
    return json(await transferStatus(inv, inv.customerEmail || r.customerEmail, Number(q.get("since")) || Date.now()));
  }
  const ref = q.get("ref") || "";
  if (!/^ZG[ID]-[a-z0-9]+-[a-f0-9]{8}$/i.test(ref)) return bad("Unknown payment", 404);
  const r = await checkAttempt(ref);
  return json({ status: r.status === "unknown" ? "failed" : r.status }, 200);
}
