import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { AdminSignOut } from "@/components/AdminForms";

export const metadata = { title: { default: "Admin", template: "%s | Zulhaco Admin" }, robots: { index: false, follow: false } };

export default async function PanelLayout({ children }) {
  const staff = await requireStaff();
  const items = [
    ["/admin", "Dashboard", true], ["/admin/requests", "Requests", can(staff, "requests:read")], ["/admin/orders", "Orders", can(staff, "orders:read")],
    ["/admin/content/services", "Services", can(staff, "content:edit")], ["/admin/content/portfolio", "Portfolio", can(staff, "content:edit")],
    ["/admin/content/posts", "Insights", can(staff, "content:edit")], ["/admin/content/faqs", "FAQs", can(staff, "content:edit")],
    ["/admin/customers", "Customers", can(staff, "customers:read")], ["/admin/donations", "Donations", can(staff, "donations:read")],
    ["/admin/users", "Users", can(staff, "users:manage")], ["/admin/settings", "Settings", can(staff, "settings:write")], ["/admin/activity", "Activity", can(staff, "activity:read")],
  ].filter((i) => i[2]);
  return (
    <div className="min-h-screen bg-mist">
      <header className="bg-deep text-mist">
        <div className="wrap flex flex-wrap items-center justify-between gap-3 py-3">
          <Link href="/admin" className="no-underline">Zulhaco Admin</Link>
          <div className="flex items-center gap-3 text-sm"><span className="hidden sm:inline">{staff.name || staff.email}</span><AdminSignOut /></div>
        </div>
        <nav className="wrap flex gap-1 overflow-x-auto pb-2" aria-label="Admin">
          {items.map(([href, label]) => <Link key={href} href={href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm no-underline hover:bg-ink">{label}</Link>)}
          <a href="/" target="_blank" className="whitespace-nowrap rounded-lg px-3 py-2 text-sm no-underline hover:bg-ink">View site ↗</a>
        </nav>
      </header>
      <div className="wrap py-6">{children}</div>
    </div>
  );
}
