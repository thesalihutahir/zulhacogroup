import { json, staffGuard } from "@/lib/api";
import { db, snap } from "@/lib/firebase-admin";
import { memo } from "@/lib/memo";

/** Customers matching a name or phone number, for the New job form. At most six, newest first. */
export async function GET(req) {
  const g = await staffGuard("customers:view");
  if (g.error) return g.error;
  const q = (new URL(req.url).searchParams.get("q") || "").trim().toLowerCase(),
    num = q.replace(/\D/g, "");
  if (q.length < 3) return json({ results: [] });
  const all = await memo("customers:find", 20000, async () =>
    (await db().collection("customers").limit(1000).get()).docs.map(snap)
  );
  const hit = (c) =>
    `${c.name || ""} ${c.organisation || ""} ${c.email || ""}`.toLowerCase().includes(q) ||
    (num.length >= 4 &&
      String(c.phone || "")
        .replace(/\D/g, "")
        .includes(num));
  return json({
    results: all
      .filter(hit)
      .sort((a, b) => (b.lastRequestAt || 0) - (a.lastRequestAt || 0))
      .slice(0, 6)
      .map((c) => ({
        id: c.id,
        name: c.name || "",
        phone: c.phone || "",
        email: c.email || "",
        organisation: c.organisation || "",
      })),
  });
}
