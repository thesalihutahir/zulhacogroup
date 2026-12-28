import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";
import { sendsAlone } from "@/lib/core/transfers.js";
import { forgetPhones, trustPhone } from "@/lib/prove";

/** The app's fingerprint for sending money: trust this phone (after the password), or stop trusting it.
 *  Not wrapped in idempotent(): that keeps answers, and this answer holds the phone's key. */
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const b = await readJson(req);
  try {
    if (b?.off === true) {
      await forgetPhones(g.staff);
      return json({ ok: true });
    }
    if (!sendsAlone(g.staff)) return bad("Only the CEO and the CFO confirm transfers with a fingerprint.", 403);
    const phoneKey = await trustPhone(g.staff, String(b?.idToken || ""));
    await audit(g.staff, "transfer.trust_phone", { id: g.staff.uid, label: g.staff.name || g.staff.email });
    return json({ ok: true, phoneKey });
  } catch (e) {
    return json({ error: e.message, code: e.code || null }, 400);
  }
}
