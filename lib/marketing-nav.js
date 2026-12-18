import "server-only";
import { redirect } from "next/navigation";
import { can } from "./rbac";
import { getSettings } from "./settings";
import { moduleOn } from "./modules";

/** Tabs a person may use inside the Marketing hub (and a gate that sends them away if the module is off). */
export async function marketingGate(staff) {
  if (!moduleOn(await getSettings(), "marketing")) redirect("/admin");
  return [
    { id: "overview", label: "Overview", href: "/admin/marketing", ok: can(staff, "marketing:view") },
    { id: "campaigns", label: "Campaigns", href: "/admin/marketing/campaigns", ok: can(staff, "marketing:campaigns") },
    {
      id: "testimonials",
      label: "Feedback",
      href: "/admin/marketing/testimonials",
      ok: can(staff, "marketing:testimonials"),
    },
    { id: "calendar", label: "Content calendar", href: "/admin/marketing/calendar", ok: can(staff, "marketing:view") },
    { id: "seo", label: "SEO health", href: "/admin/marketing/seo", ok: can(staff, "marketing:seo") },
    {
      id: "broadcasts",
      label: "Broadcasts",
      href: "/admin/marketing/broadcasts",
      ok: can(staff, "marketing:broadcast"),
    },
  ].filter((t) => t.ok);
}
