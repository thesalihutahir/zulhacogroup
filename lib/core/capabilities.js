// Capability catalogue: every permission in the system, grouped by module.
// `restricted` capabilities can only ever be given by the Super Admin.
const c = (key, label, restricted = false) => ({ key, label, restricted });
export const MODULES = [
  {
    id: "requests",
    label: "Requests",
    caps: [
      c("requests:view", "View requests"),
      c("requests:create", "Create requests for walk-in customers"),
      c("requests:edit", "Edit, reply and change status"),
      c("requests:assign", "Assign requests to staff"),
    ],
  },
  {
    id: "quotes",
    label: "Quotes",
    caps: [
      c("quotes:create", "Create and edit quotes"),
      c("quotes:approve", "Approve quotes (up to the first limit)"),
      c("quotes:approve_executive", "Give executive approval (above the first limit)"),
      c("quotes:pricing", "Set product costs and profit for automatic pricing"),
    ],
  },
  {
    id: "orders",
    label: "Orders",
    caps: [
      c("orders:view", "View orders"),
      c("orders:edit", "Update orders and delivery"),
      c("orders:handover", "Hand over finished jobs"),
    ],
  },
  {
    id: "invoices",
    label: "Invoices and payments",
    caps: [
      c("invoices:view", "View invoices"),
      c("invoices:create", "Create invoices and credit notes"),
      c("invoices:void", "Void invoices"),
      c("payments:view", "View payments"),
      c("payments:take", "Take a customer's payment on a job"),
      c("payments:record", "Record payments, pay approved expenses and settle online payments"),
      c("payments:refund", "Ask for a refund"),
      c("payments:refund_approve", "Approve a refund someone else asked for"),
    ],
  },
  {
    id: "customers",
    label: "Customers",
    caps: [
      c("customers:view", "View customers"),
      c("customers:edit", "Edit customers"),
      c("customers:merge", "Merge duplicate customers"),
      c("customers:privacy", "Export or erase a customer's personal data"),
    ],
  },
  {
    id: "mail",
    label: "Company email",
    caps: [c("mail:use", "Read and send email from the company’s addresses")],
  },
  {
    id: "content",
    label: "Website content",
    caps: [
      c("content:edit", "Edit content (drafts)"),
      c("content:publish", "Publish content"),
      c("content:delete", "Delete content"),
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    caps: [
      c("marketing:view", "View marketing dashboards"),
      c("marketing:campaigns", "Manage campaigns and codes"),
      c("marketing:testimonials", "Approve testimonials"),
      c("marketing:seo", "Manage SEO"),
      c("marketing:broadcast", "Send broadcasts"),
    ],
  },
  {
    id: "tasks",
    label: "Tasks",
    caps: [
      c("tasks:view_own", "See own tasks"),
      c("tasks:view_all", "See all tasks"),
      c("tasks:assign", "Assign tasks"),
    ],
  },
  {
    id: "reports",
    label: "Reports",
    caps: [
      c("reports:view_division", "Division reports"),
      c("reports:view_group", "Group-wide reports"),
      c("reports:submit", "Submit monthly division reports"),
      c("reports:review", "Review division reports"),
      c("reports:manage_targets", "Set division targets"),
    ],
  },
  {
    id: "finance",
    label: "Accounting",
    caps: [
      c("finance:ledger_view", "View the ledger"),
      c("finance:journals_post", "Post journal entries"),
      c("finance:reports_view", "Financial statements"),
      c("finance:expenses_submit", "Submit expenses"),
      c("finance:expenses_approve", "Approve expenses"),
      c("finance:budgets_manage", "Manage budgets"),
      c("finance:periods_close", "Close accounting periods"),
      c("finance:records_view", "See bills, loans, assets, owners' money and cash, without changing them"),
      c("finance:assets", "Keep the fixed asset register"),
      c("finance:loans", "Record Murabaha and loans, and pay instalments"),
      c("finance:bills", "Record supplier bills and pay them"),
      c("finance:owners", "Record owners' money in and out"),
      c("finance:cash", "Move money between bank, cash and petty cash; petty cash spending"),
      c("finance:reconcile", "Import bank statements and reconcile the bank"),
    ],
  },
  {
    id: "payroll",
    label: "Payroll",
    caps: [
      c("payroll:view_all", "View all payroll"),
      c("payroll:prepare", "Prepare pay runs"),
      c("payroll:approve", "Approve pay runs"),
      c("payroll:disburse", "Release payments"),
    ],
  },
  {
    id: "hr",
    label: "People",
    caps: [
      c("hr:staff_view", "View staff directory"),
      c("hr:staff_edit", "Edit staff records"),
      c("hr:leave_approve", "Approve leave"),
      c("hr:recruitment", "Manage recruitment"),
      c("hr:appraisals", "Manage appraisals"),
    ],
  },
  {
    id: "inventory",
    label: "Stock and suppliers",
    caps: [
      c("inventory:view", "View stock"),
      c("inventory:edit", "Edit stock and suppliers"),
      c("inventory:purchase_approve", "Approve purchases"),
      c("inventory:count", "Record stock counts"),
    ],
  },
  {
    id: "donations",
    label: "Donations (Aid)",
    caps: [c("donations:view", "View donations"), c("donations:manage", "Manage donors and fund use")],
  },
  {
    id: "governance",
    label: "Governance",
    caps: [c("governance:resolutions", "Resolutions register"), c("governance:filings", "Filing calendar")],
  },
  {
    id: "users",
    label: "Users and roles",
    caps: [
      c("users:view", "View staff accounts"),
      c("users:assign_roles", "Assign roles"),
      c("users:manage_staff", "Create and deactivate staff"),
      c("roles:manage", "Create and edit custom roles"),
    ],
  },
  {
    id: "settings",
    label: "Settings and audit",
    caps: [
      c("settings:edit", "Edit technical settings (modules, security, integrations)"),
      c("settings:business", "Edit business settings (bank details, VAT, deposits, payment options)"),
      c("activity:view", "View the activity log"),
    ],
  },
  {
    id: "system",
    label: "System",
    caps: [c("system:view", "View system health", true), c("system:manage", "Manage system switches", true)],
  },
];
export const ALL_CAPS = MODULES.flatMap((m) => m.caps);
export const CAP_KEYS = ALL_CAPS.map((x) => x.key);
export const RESTRICTED = new Set(ALL_CAPS.filter((x) => x.restricted).map((x) => x.key));

/** Expand "module:*" shortcuts and validate against the catalogue. */
export function expand(list) {
  const out = new Set();
  for (const k of list) {
    if (k === "*") CAP_KEYS.forEach((x) => out.add(x));
    else if (k.endsWith(":*")) CAP_KEYS.filter((x) => x.startsWith(k.slice(0, -1))).forEach((x) => out.add(x));
    else if (CAP_KEYS.includes(k)) out.add(k);
  }
  return [...out];
}

/** Who may open a file attached to a money record, by the record it belongs to. */
export const RECORD_SCOPES = {
  asset: ["finance:assets", "finance:ledger_view"],
  loan: ["finance:loans", "finance:ledger_view"],
  bill: ["finance:bills", "finance:ledger_view"],
  owner: ["finance:owners", "finance:records_view"],
  stockcount: ["inventory:count", "finance:ledger_view"],
  bank: ["finance:reconcile"],
  transfer: ["finance:expenses_submit", "finance:expenses_approve", "finance:ledger_view"],
  expense: ["finance:expenses_submit", "finance:expenses_approve", "finance:ledger_view"],
};
