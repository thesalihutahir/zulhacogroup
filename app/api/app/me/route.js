import { json, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { navItemsFor, sectionsFor, SECTIONS } from "@/lib/nav";
import { lensesFor } from "@/lib/dash";
import { isSystemAccount, roleLabel } from "@/lib/core/roles.js";
import { photoOf } from "@/lib/core/avatar.js";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { divisions } from "@/lib/content";

export const dynamic = "force-dynamic";
const APP_CAPS = [
  "requests:view",
  "requests:edit",
  "requests:create",
  "orders:view",
  "orders:edit",
  "tasks:view_own",
  "tasks:view_all",
  "tasks:assign",
  "payments:record",
];

/** Who is signed in to the Android app, what they may do, and the web pages their menu holds. */
export async function GET() {
  const g = await staffGuard(null, null, { allowEnroll: true });
  if (g.error) return g.error;
  const s = g.staff,
    settings = await getSettings(),
    menu = navItemsFor(s, settings.modules, { can, system: isSystemAccount(s) });
  return json({
    uid: s.uid,
    name: s.name || s.email,
    email: s.email,
    title: s.title || "",
    photo: photoOf(s),
    mustEnroll: !!s.mustEnroll,
    roles: s.protected
      ? "Super Admin (protected)"
      : [...new Set((s.assignments || []).map((a) => roleLabel(a.roleId, s.map)))].join(", ") || "Staff",
    isProtected: !!s.protected,
    employee: !isSystemAccount(s),
    can: Object.fromEntries(APP_CAPS.map((c) => [c, can(s, c)])),
    tasksOn: settings.modules?.tasks !== false,
    lenses: lensesFor(s),
    menu: menu.map((i) => ({
      href: i.href,
      label: i.label,
      sub: i.sub || "",
      group: i.group || "",
      icon: i.icon,
      section: i.section,
      hub: i.section,
    })),
    hubs: SECTIONS.map(({ id, label, icon }) => ({ id, label, icon, intro: "" })),
    // The side menu: the sections this person may open.
    sections: sectionsFor(menu),
    divisions: [{ slug: "group", name: "Zulhaco Group" }, ...divisions.map((d) => ({ slug: d.slug, name: d.name }))],
    labels: { request: REQUEST_STATUS, order: ORDER_STATUS },
  });
}
