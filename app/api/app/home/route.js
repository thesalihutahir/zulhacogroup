import { json, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { lensesFor, loadDashData } from "@/lib/dash";
import { getSettings } from "@/lib/settings";
import { navItemsFor } from "@/lib/nav";
import { isSystemAccount } from "@/lib/core/roles.js";
import { homeBlocks, arranged } from "@/lib/core/home-blocks.js";
import { naira } from "@/lib/format";
import { db } from "@/lib/firebase-admin";
import site from "@/lib/site.json";

export const dynamic = "force-dynamic";
const DIV = Object.fromEntries([
  ...site.divisions.map((d) => [d.slug, d.name.replace("Zulhaco ", "")]),
  ["group", "General"],
]);
const FIGURES_TITLE = {
  group: "Jobs and orders",
  division: "Jobs and orders",
  queue: "Jobs and orders",
  finance: "Money",
  mywork: "My work",
  system: "System",
};

/** The Android app's Home: the same dashboards as the website's Home (lib/core/home-blocks.js), as data. */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const staff = g.staff;
  const view = new URL(req.url).searchParams.get("view");
  const lenses = lensesFor(staff);
  const current = lenses.find((l) => l.id === view)?.id || lenses[0].id;
  const [data, settings, mine] = await Promise.all([
    loadDashData(staff, current),
    getSettings(),
    db()
      .collection("staff")
      .doc(staff.uid)
      .get()
      .catch(() => null),
  ]);
  const layout = (mine?.exists && mine.data().homeLayout) || {};
  const b = homeBlocks(current, data, DIV, staff.uid);
  const figures = arranged(b.figures, layout[`figures_${current.replace(/:/g, "_")}`]).map((f) => ({
    ...f,
    text:
      typeof f.value === "number" ? (f.format === "naira" ? naira(f.value) : f.value.toLocaleString("en-NG")) : f.value,
  }));
  const menu = arranged(
    navItemsFor(staff, settings.modules, { can, system: isSystemAccount(staff) })
      .filter((i) => i.href !== "/admin")
      .map(({ href, label, icon }) => ({ href, label, icon })),
    layout.menu,
    (i) => i.href
  );
  const hour = new Date(Date.now() + 3600000).getUTCHours();
  return json({
    hello: `${hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}, ${(staff.name || "").split(" ")[0] || "there"}`,
    date: new Date(Date.now() + 3600000).toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }),
    canCreate: can(staff, "requests:create"),
    lenses,
    current,
    figuresTitle: FIGURES_TITLE[current.split(":")[0]] || "Jobs and orders",
    attention: b.attention || null,
    figures,
    menu,
    panels: b.panels.map((p) =>
      p.body.kind === "list" && p.body.format === "naira"
        ? { ...p, body: { ...p.body, rows: p.body.rows.map((r) => ({ ...r, text: naira(r.value) })) } }
        : p
    ),
    notes: data.notes,
  });
}
