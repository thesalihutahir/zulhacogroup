import { json, bad, staffGuard } from "@/lib/api";
import { listBanks, paystackReady } from "@/lib/payroll";

let cache = null;
export async function GET() {
  const g = await staffGuard("payroll:prepare");
  if (g.error) return g.error;
  if (!paystackReady()) return json({ banks: [] });
  try {
    if (!cache || Date.now() - cache.at > 86400000) cache = { at: Date.now(), banks: await listBanks() };
    return json({ banks: cache.banks });
  } catch (e) {
    return bad(e.message, 502);
  }
}
