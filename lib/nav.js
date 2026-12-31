// Admin navigation (approved 27 Dec 2026; My Profile added 28 Dec): the same sections on the website and in the app. A section shows
// when the person may open at least one of its pages. The other pages are rows on the Money and Settings screens.
export const SECTIONS = [
  { id: "home", label: "Home", icon: "home", href: "/admin" },
  { id: "jobs", label: "Jobs", icon: "briefcase", href: "/admin/jobs" },
  { id: "customers", label: "Customers", icon: "users", href: "/admin/customers" },
  { id: "mail", label: "Email", icon: "mail", href: "/admin/mail" },
  { id: "prices", label: "Prices", icon: "quote", href: "/admin/pricing" },
  { id: "money", label: "Money", icon: "wallet", href: "/admin/money" },
  { id: "settings", label: "Settings", icon: "cog", href: "/admin/settings" },
  { id: "me", label: "My Profile", icon: "user", href: "/admin/me" },
];

// `sub` is the line under the name on the Money and Settings screens; `group` is the heading it sits under there.
export const ADMIN_NAV = [
  { href: "/admin", label: "Home", icon: "home", section: "home" },
  { href: "/admin/jobs", label: "Jobs", icon: "briefcase", section: "jobs", cap: ["requests:view", "orders:view"] },
  { href: "/admin/scan", label: "Hand over", icon: "qr", section: "jobs", cap: ["orders:handover", "orders:edit"] },
  { href: "/admin/customers", label: "Customers", icon: "users", section: "customers", cap: "customers:view" },
  { href: "/admin/mail", label: "Email", icon: "mail", section: "mail", cap: "mail:open" },
  {
    href: "/admin/pricing",
    label: "Prices",
    icon: "quote",
    section: "prices",
    cap: ["quotes:pricing", "quotes:create"],
  },

  {
    href: "/admin/money/transactions",
    label: "Transactions",
    sub: "Every payment in and out",
    icon: "list",
    section: "money",
    cap: "finance:ledger_view",
    module: "finance",
  },
  {
    href: "/admin/finance",
    label: "Income and expenses",
    sub: "What came in and what went out",
    icon: "trend-up",
    section: "money",
    cap: ["finance:reports_view", "finance:ledger_view"],
    module: "finance",
    exact: true,
  },
  {
    href: "/admin/finance/invoices",
    label: "Owed to us",
    sub: "Customers who still have to pay",
    icon: "user",
    section: "money",
    cap: "invoices:view",
    module: "finance",
  },
  {
    href: "/admin/finance/expenses",
    label: "Expenses",
    sub: "Ask to spend, approve and pay",
    icon: "coins",
    section: "money",
    cap: "finance:expenses_submit",
    module: "expenses",
    // Their way in when they cannot open Income and expenses, which has the same button and list.
    unless: ["finance:reports_view", "finance:ledger_view"],
  },
  {
    href: "/admin/finance/payments",
    label: "Paystack",
    sub: "Online payments, refunds and payouts",
    icon: "card",
    section: "money",
    cap: "payments:view",
    module: "finance",
  },
  {
    href: "/admin/payroll",
    label: "Payroll",
    sub: "Prepare and approve salaries",
    icon: "users",
    section: "money",
    cap: "payroll:view_all",
    module: "payroll",
  },
  {
    href: "/admin/finance/match",
    label: "Match with the bank",
    sub: "Compare the bank statement with our books",
    icon: "bank",
    section: "money",
    cap: "finance:reconcile",
    module: "finance",
  },
  {
    href: "/admin/finance/records",
    label: "Bills, loans and assets",
    sub: "Suppliers, owners, stock and the cash box",
    icon: "folder",
    section: "money",
    cap: [
      "finance:records_view",
      "finance:assets",
      "finance:loans",
      "finance:bills",
      "finance:owners",
      "finance:cash",
      "inventory:count",
    ],
    module: "finance",
  },
  {
    href: "/admin/approvals",
    label: "Price cuts",
    sub: "Quotes below the list, for a director",
    icon: "quote",
    section: "money",
    cap: ["quotes:approve", "quotes:approve_executive"],
  },
  {
    href: "/admin/finance/books",
    label: "Reports",
    sub: "For you, the bank and the tax office",
    icon: "chart",
    section: "money",
    cap: "finance:reports_view",
    module: "finance",
  },

  {
    href: "/admin/users",
    label: "Staff and positions",
    sub: "Who can sign in and what they can do",
    icon: "users",
    section: "settings",
    cap: "users:view",
  },
  {
    href: "/admin/people",
    label: "Staff details",
    sub: "Contacts and work details",
    icon: "people",
    section: "settings",
    group: "Staff",
    cap: "hr:staff_view",
    module: "people",
  },
  {
    href: "/admin/settings/company",
    label: "Company details",
    sub: "Contacts and opening hours",
    icon: "building",
    section: "settings",
    cap: ["settings:edit", "settings:business"],
  },
  {
    href: "/admin/settings/payments",
    label: "Payments and invoices",
    sub: "Ways to pay, bank accounts, VAT",
    icon: "card",
    section: "settings",
    cap: ["settings:edit", "settings:business"],
  },
  {
    href: "/admin/settings/rules",
    label: "Rules and limits",
    sub: "Spending limits, reply times",
    icon: "shield",
    section: "settings",
    cap: ["settings:edit", "settings:business"],
  },
  {
    href: "/admin/settings/divisions",
    label: "Request form",
    sub: "Divisions customers can choose",
    icon: "list",
    section: "settings",
    group: "Website text",
    cap: ["settings:edit", "settings:business"],
  },
  {
    href: "/admin/inventory",
    label: "Stock and suppliers",
    sub: "Materials, when to reorder, purchases",
    icon: "box",
    section: "settings",
    group: "Records",
    cap: "inventory:view",
    module: "inventory",
  },
  {
    href: "/admin/governance",
    label: "Company papers",
    sub: "Tax, CAC and other deadlines",
    icon: "folder",
    section: "settings",
    group: "Records",
    cap: ["governance:filings", "governance:resolutions"],
  },
  {
    href: "/admin/notifications",
    label: "Notifications",
    sub: "What happened while you were away",
    icon: "bell",
    section: "settings",
    group: "You",
  },
  {
    href: "/admin/settings/pictures",
    label: "Home page pictures",
    sub: "Photos of finished work on the home pages",
    icon: "image",
    section: "settings",
    group: "Website text",
    cap: "content:publish",
  },
  {
    href: "/admin/content/services",
    label: "Services",
    sub: "What each division offers",
    icon: "apps",
    section: "settings",
    group: "Website text",
    cap: "content:edit",
  },
  {
    href: "/admin/content/portfolio",
    label: "Our work",
    sub: "Finished work, with its pictures",
    icon: "image",
    section: "settings",
    group: "Website text",
    cap: "content:edit",
  },
  {
    href: "/admin/content/posts",
    label: "Insights",
    sub: "Articles",
    icon: "edit",
    section: "settings",
    group: "Website text",
    cap: "content:edit",
  },
  {
    href: "/admin/content/faqs",
    label: "FAQs",
    sub: "Questions customers ask",
    icon: "info",
    section: "settings",
    group: "Website text",
    cap: "content:edit",
  },
  {
    href: "/admin/activity",
    label: "Who did what",
    sub: "Every change, with name and time",
    icon: "clock",
    section: "settings",
    group: "Records",
    cap: "activity:view",
  },
  {
    href: "/admin/privacy",
    label: "Privacy requests",
    sub: "Customers asking for their data",
    icon: "lock",
    section: "settings",
    group: "Records",
    cap: "customers:privacy",
  },
  {
    href: "/admin/system",
    label: "System health",
    sub: "Email, uploads and background jobs",
    icon: "device",
    section: "settings",
    group: "Records",
    cap: "system:view",
  },
  {
    href: "/admin/me",
    label: "My Profile",
    sub: "Your details, payslips, password and second step",
    icon: "user",
    section: "me",
  },
];

/** Groups of the Settings section that are one row on the Settings screen and a short list behind it. */
export const SETTINGS_LISTS = [
  {
    href: "/admin/settings/website",
    label: "Website",
    sub: "Request form, services, photos, articles",
    icon: "apps",
    group: "Website text",
  },
  {
    href: "/admin/settings/records",
    label: "Records",
    sub: "Stock, company papers, who did what",
    icon: "folder",
    group: "Records",
  },
];
/** The rows of the Settings screen, from the pages this person may open. The Staff page leads to Staff details, so that has a row
 *  of its own only for someone who cannot open the Staff page. */
export function settingsRows(items) {
  const mine = items.filter((i) => i.section === "settings"),
    own = (g) => mine.filter((i) => (i.group || "") === g),
    staff = own("").some((i) => i.href === "/admin/users") ? [] : own("Staff");
  return [...staff, ...own(""), ...SETTINGS_LISTS.filter((l) => own(l.group).length)];
}

/** The admin pages this person may open, in menu order. `can` is lib/rbac's; `system` = technical account (no employee pages). */
export function navItemsFor(staff, modules = {}, { can, system = false }) {
  return ADMIN_NAV.filter(
    (i) =>
      (!i.cap || [].concat(i.cap).some((c) => can(staff, c))) &&
      (!i.module || modules[i.module] !== false) &&
      !(i.unless || []).some((c) => can(staff, c)) &&
      !(i.employee && system)
  );
}
/** The sections of the side menu for those pages. */
export const sectionsFor = (items) => SECTIONS.filter((s) => items.some((i) => i.section === s.id));

const under = (path, href) => path === href || path.startsWith(`${href}/`);
// Pages that are not in the list but belong to a section.
const EXTRA = [
  ["/admin/orders", "jobs"],
  ["/admin/money", "money"],
  ["/admin/requests", "jobs"],
  ["/admin/donations", "money"],
  ["/admin/aid", "money"],
  ["/admin/marketing", "settings"],
  ["/admin/settings", "settings"],
  ["/admin/pay", "me"],
  ["/admin/security", "me"],
];

/** Which section a page belongs to. */
export function sectionOf(path) {
  const top = SECTIONS.find((s) => s.href === path);
  if (top) return top.id;
  const page = [...ADMIN_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => i.href !== "/admin" && under(path, i.href));
  return page?.section || EXTRA.find(([h]) => under(path, h))?.[1] || "home";
}

/** Where the back button leads. null on the main screens, which show the menu button instead. */
export function parentOf(path) {
  if (SECTIONS.some((s) => s.href === path)) return null;
  const up = [...ADMIN_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => i.href !== "/admin" && i.href !== path && !i.exact && path.startsWith(`${i.href}/`));
  if (up) return up.href;
  const group = ADMIN_NAV.find((i) => i.href === path)?.group;
  return (SETTINGS_LISTS.find((l) => l.group === group) || SECTIONS.find((s) => s.id === sectionOf(path))).href;
}
