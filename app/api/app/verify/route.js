import { json, bad, staffGuard } from "@/lib/api";
import { KINDS } from "@/lib/verify";
import { checkCode } from "@/lib/verify-page";

export const dynamic = "force-dynamic";

/** A scanned check code (/v/{kind}/{key}/{sig}) for the app: the same result as the website's check page. */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const kind = u.get("kind") || "",
    key = (u.get("key") || "").slice(0, 120),
    sig = (u.get("sig") || "").slice(0, 120);
  if (!Object.hasOwn(KINDS, kind)) return bad("Unknown code", 400);
  return json(await checkCode(kind, key, sig, g.staff));
}
