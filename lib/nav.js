// Admin navigation. Each item shows only if the person holds the capability.
export const ADMIN_NAV = [
  { href: "/admin", label: "Home", icon: "home", section: "Overview", phone: true },
  { href: "/admin/requests", label: "Requests", icon: "list", section: "Work", cap: "requests:view", phone: true },
  { href: "/admin/orders", label: "Orders", icon: "box", section: "Work", cap: "orders:view", phone: true },
  {
    href: "/admin/approvals",
    label: "Approvals",
    icon: "check",
    section: "Work",
    cap: ["quotes:approve", "quotes:approve_executive"],
  },
  {
    href: "/admin/pricing",
    label: "Pricing",
    icon: "coins",
    section: "Work",
    cap: ["quotes:pricing", "quotes:create"],
  },
  {
    href: "/admin/tasks",
    label: "Tasks",
    icon: "task",
    section: "Work",
    cap: ["tasks:view_own", "tasks:view_all", "tasks:assign"],
    module: "tasks",
  },
  { href: "/admin/customers", label: "Customers", icon: "users", section: "Work", cap: "customers:view" },
  { href: "/admin/content/services", label: "Services", icon: "apps", section: "Website", cap: "content:edit" },
  { href: "/admin/content/portfolio", label: "Portfolio", icon: "image", section: "Website", cap: "content:edit" },
  { href: "/admin/content/posts", label: "Insights", icon: "edit", section: "Website", cap: "content:edit" },
  { href: "/admin/content/faqs", label: "FAQs", icon: "info", section: "Website", cap: "content:edit" },
  {
    href: "/admin/targets",
    label: "Targets",
    icon: "target",
    section: "Performance",
    cap: "reports:view_division",
    module: "targets",
  },
  {
    href: "/admin/reports",
    label: "Reports",
    icon: "file",
    section: "Performance",
    cap: "reports:view_division",
    module: "reports",
  },
  {
    href: "/admin/marketing",
    label: "Marketing",
    icon: "megaphone",
    section: "Marketing",
    cap: "marketing:view",
    module: "marketing",
  },
  {
    href: "/admin/finance",
    label: "Finance",
    icon: "pie",
    section: "Money",
    cap: ["finance:reports_view", "finance:ledger_view"],
    module: "finance",
    exact: true,
  },
  {
    href: "/admin/finance/invoices",
    label: "Invoices",
    icon: "receipt",
    section: "Money",
    cap: "invoices:view",
    module: "finance",
  },
  {
    href: "/admin/finance/payments",
    label: "Online payments",
    icon: "card",
    section: "Money",
    cap: "payments:view",
    module: "finance",
  },
  {
    href: "/admin/finance/ledger",
    label: "Ledger",
    icon: "book",
    section: "Money",
    cap: "finance:ledger_view",
    module: "finance",
  },
  {
    href: "/admin/finance/expenses",
    label: "Expenses",
    icon: "coins",
    section: "Money",
    cap: "finance:expenses_submit",
    module: "expenses",
  },
  {
    href: "/admin/finance/budgets",
    label: "Budgets",
    icon: "line",
    section: "Money",
    cap: "finance:budgets_manage",
    module: "expenses",
  },
  {
    href: "/admin/inventory",
    label: "Stock",
    icon: "grid",
    section: "Operations",
    cap: "inventory:view",
    module: "inventory",
  },
  {
    href: "/admin/payroll",
    label: "Payroll",
    icon: "wallet",
    section: "People",
    cap: "payroll:view_all",
    module: "payroll",
  },
  { href: "/admin/me/pay", label: "My pay", icon: "bank", section: "People", module: "payroll", employee: true },
  { href: "/admin/people", label: "People", icon: "people", section: "People", cap: "hr:staff_view", module: "people" },
  { href: "/admin/leave", label: "Leave", icon: "leave", section: "People", module: "people", employee: true },
  {
    href: "/admin/recruitment",
    label: "Recruitment",
    icon: "briefcase",
    section: "People",
    cap: "hr:recruitment",
    module: "recruitment",
  },
  { href: "/admin/governance", label: "Governance", icon: "flag", section: "Company", cap: "governance:filings" },
  { href: "/admin/aid", label: "Aid funds", icon: "handheart", section: "Aid", cap: "donations:view" },
  { href: "/admin/donations", label: "Donations", icon: "heart", section: "Aid", cap: "donations:view" },
  { href: "/admin/privacy", label: "Privacy", icon: "lock", section: "Company", cap: "customers:privacy" },
  { href: "/admin/users", label: "Accounts", icon: "key", section: "Admin", cap: "users:view" },
  { href: "/admin/roles", label: "Roles", icon: "shield", section: "Admin", cap: "roles:manage" },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: "cog",
    section: "Admin",
    cap: ["settings:edit", "settings:business"],
  },
  { href: "/admin/activity", label: "Activity", icon: "clock", section: "Admin", cap: "activity:view" },
  { href: "/admin/system", label: "System health", icon: "device", section: "Admin", cap: "system:view" },
];

// The admin is organised in hubs (approved redesign, 19 Dec 2026). Each nav item belongs to the hub of its section.
export const HUBS = [
  { id: "today", label: "Home", icon: "home", href: "/admin" },
  { id: "work", label: "Work", icon: "briefcase", href: "/admin/hub/work" },
  { id: "money", label: "Money", icon: "wallet", href: "/admin/hub/money" },
  { id: "people", label: "People", icon: "people", href: "/admin/hub/people" },
  { id: "website", label: "Website", icon: "globe", href: "/admin/hub/website" },
  { id: "aid", label: "Aid", icon: "handheart", href: "/admin/hub/aid" },
  { id: "company", label: "Company", icon: "building", href: "/admin/hub/company" },
];
const SECTION_HUB = {
  Overview: "today",
  Work: "work",
  Performance: "work",
  Operations: "work",
  Website: "website",
  Marketing: "website",
  Money: "money",
  People: "people",
  Aid: "aid",
  Company: "company",
  Admin: "company",
};
export const hubOf = (item) => SECTION_HUB[item.section] || "company";

/** The admin pages this person may open, in menu order. `can` is lib/rbac's; `system` = technical account (no employee pages). */
export function navItemsFor(staff, modules = {}, { can, system = false }) {
  return ADMIN_NAV.filter(
    (i) =>
      (!i.cap || [].concat(i.cap).some((c) => can(staff, c))) &&
      (!i.module || modules[i.module] !== false) &&
      !(i.employee && system)
  );
}
