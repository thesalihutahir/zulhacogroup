import { json, bad, readJson, staffGuard } from "@/lib/api";
import { saveAppToken, removeAppToken } from "@/lib/push";

export const dynamic = "force-dynamic";

/** The admin app's phone notifications. Body: { token } to register this phone's Firebase Cloud Messaging token
 *  for the signed-in staff member, or { token, action: "off" } to stop (also used when signing out). */
export async function POST(req) {
  const g = await staffGuard(null, null, { allowEnroll: true });
  if (g.error) return g.error;
  const b = await readJson(req),
    token = String(b?.token || "");
  if (b?.action === "off") {
    await removeAppToken(token);
    return json({ ok: true });
  }
  try {
    await saveAppToken(token, g.staff.uid);
  } catch (e) {
    return bad(e.message);
  }
  return json({ ok: true });
}
