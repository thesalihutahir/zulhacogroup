import { json, bad, limited } from "@/lib/api";
import { checkAttempt } from "@/lib/payments";

/** The payment page asks this every few seconds until the money arrives. Only says pending / success / failed. */
export async function GET(req) {
  if (await limited(req, "paystatus", 60, 5 * 60000, { shared: false })) return bad("Too many checks.", 429);
  const ref = new URL(req.url).searchParams.get("ref") || "";
  if (!/^ZG[ID]-[a-z0-9]+-[a-f0-9]{8}$/i.test(ref)) return bad("Unknown payment", 404);
  const r = await checkAttempt(ref);
  return json({ status: r.status === "unknown" ? "failed" : r.status }, 200);
}
