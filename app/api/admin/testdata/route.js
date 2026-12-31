import { headers } from "next/headers";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { protectedUid } from "@/lib/roles-store";
import { audit } from "@/lib/audit";
import { proveIdentity } from "@/lib/prove";
import { lagosToday } from "@/lib/books";
import { getStatus, preview, seedAll, clearAll, startFresh, copyOfRecords } from "@/lib/testdata";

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

export async function GET(req) {
  const g = await guard();
  if (g.error) return g.error;
  // A copy to keep, before everything is deleted.
  if (new URL(req.url).searchParams.get("copy"))
    return new Response(JSON.stringify(await copyOfRecords(), null, 1), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="zulhaco-records-${lagosToday()}.json"`,
        "cache-control": "no-store",
      },
    });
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
    const typed = String(b?.confirm || "")
      .trim()
      .toUpperCase();
    if (b?.action === "clear") {
      if (typed !== "CLEAR") return bad("Type CLEAR to confirm");
      const r = await clearAll({ by: g.staff.uid });
      await audit(g.staff, "testdata.clear", { type: "system", id: "testdata" }, { accounts: r.accounts });
      return json({ ok: true, ...r });
    }
    if (b?.action === "fresh") {
      if (typed !== "START FRESH") return bad("Type START FRESH to confirm");
      await proveIdentity(g.staff, { idToken: b.idToken });
      const r = await startFresh({ by: g.staff.uid });
      await audit(g.staff, "system.fresh", { type: "system", id: "testdata" }, r);
      return json({ ok: true, ...r });
    }
    // Apps from before 31 December 2026 still show this button.
    if (b?.action === "golive") return bad("Use Start fresh on the website, under System health.", 409);
    return bad("Unknown action");
  } catch (e) {
    console.error("testdata", e.message);
    return bad(e.message, 409);
  }
}
