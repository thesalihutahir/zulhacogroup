import { json, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { lensesFor, loadDashData } from "@/lib/dash";
import { getSettings } from "@/lib/settings";
import { navItemsFor } from "@/lib/nav";
import { isSystemAccount } from "@/lib/core/roles.js";
import { loadHome } from "@/lib/home-page";
import { homeBlocks, arranged } from "@/lib/core/home-blocks.js";
import { db } from "@/lib/firebase-admin";
import { DIV, figureForApp, panelsForApp } from "@/lib/app-blocks";

export const dynamic = "force-dynamic";
const FIGURES_TITLE = {
  group: "Jobs and orders",
  division: "Jobs and orders",
  queue: "Jobs and orders",
  finance: "Money",
  mywork: "My work",
  system: "System",
};

const greeting = () => {
  const hour = new Date(Date.now() + 3600000).getUTCHours(); // Lagos
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

/** The Android app's Home. ?v=2: the same Home as the website (lib/home-page.js). Without it: the dashboards that
 *  app builds before 40 draw; this goes once nobody has one of those. */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const staff = g.staff;
  const query = new URL(req.url).searchParams,
    first = (staff.name || "").split(" ")[0] || "there";
  if (query.get("v") === "2") return json({ hello: `${greeting()}, ${first}`, ...(await loadHome(staff)) });
  const view = query.get("view");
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
  const figures = arranged(b.figures, layout[`figures_${current.replace(/:/g, "_")}`]).map(figureForApp);
  const menu = arranged(
    navItemsFor(staff, settings.modules, { can, system: isSystemAccount(staff) })
      .filter((i) => i.href !== "/admin")
      .map(({ href, label, icon }) => ({ href, label, icon })),
    layout.menu,
    (i) => i.href
  );
  return json({
    hello: `${greeting()}, ${first}`,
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
    panels: panelsForApp(b.panels),
    notes: data.notes,
  });
}
