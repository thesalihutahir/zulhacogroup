import { json, bad, readJson, sameOrigin } from "@/lib/api";
import { getSession } from "@/lib/session";
import { pushOn, pushPublicKey, saveSubscription, removeSubscription } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Is push switched on, and the public key browsers need to subscribe. */
export async function GET() {
  return json({ on: pushOn(), publicKey: pushPublicKey() });
}

/** Turn notifications on or off for this browser. Needs a signed-in staff member or client. */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  const s = await getSession();
  if (!s?.uid && !s?.email) return bad("Please sign in first.", 401);
  const b = await readJson(req);
  if (b?.action === "off") {
    await removeSubscription(String(b.endpoint || ""));
    return json({ ok: true });
  }
  if (!pushOn()) return bad("Notifications are not switched on for this website yet.", 503);
  try {
    await saveSubscription(b?.subscription, { uid: s.uid, email: s.email, staff: s.staff === true });
  } catch (e) {
    return bad(e.message);
  }
  return json({ ok: true });
}
