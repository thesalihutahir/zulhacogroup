import { headers } from "next/headers";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { protectedUid } from "@/lib/roles-store";
import { audit } from "@/lib/audit";
import { getStatus, preview, seedAll, clearAll } from "@/lib/testdata";

export const maxDuration = 300;

/** Test data is for the Super Admin account only (PROTECTED_SUPER_ADMIN_UID), with two-factor done. */
async function guard() {
  const g = await staffGuard();
  if (g.error) return g;
  if (g.staff.uid !== protectedUid()) return { error: bad("Only the Super Admin can manage test data", 403) };
  return g;
}
const originOf = async (req) => {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
};

export async function GET() {
  const g = await guard();
  if (g.error) return g.error;
  const [status, p] = await Promise.all([getStatus(), preview()]);
  return json({ ok: true, status, preview: p });
}

export async function POST(req) {
  const g = await guard();
  if (g.error) return g.error;
  const b = await readJson(req);
  try {
    if (b?.action === "seed") {
      const r = await seedAll({ origin: await originOf(req), by: g.staff.uid });
      await audit(g.staff, "testdata.seed", { type: "system", id: "testdata" }, { logins: r.logins.length });
      return json({ ok: true, ...r });
    }
    if (b?.action === "clear" || b?.action === "golive") {
      const lock = b.action === "golive";
      if (
        String(b.confirm || "")
          .trim()
          .toUpperCase() !== (lock ? "GO LIVE" : "CLEAR")
      )
        return bad(lock ? "Type GO LIVE to confirm" : "Type CLEAR to confirm");
      const r = await clearAll({ by: g.staff.uid, lock });
      await audit(
        g.staff,
        lock ? "testdata.golive" : "testdata.clear",
        { type: "system", id: "testdata" },
        { accounts: r.accounts }
      );
      return json({ ok: true, ...r });
    }
    return bad("Unknown action");
  } catch (e) {
    console.error("testdata", e.message);
    return bad(e.message, 409);
  }
}
