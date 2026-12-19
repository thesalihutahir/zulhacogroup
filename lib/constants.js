export const ROLES = {
  super_admin: "Super Admin",
  group_admin: "Group Admin",
  finance: "Finance",
  division_manager: "Division Manager",
  sales_support: "Sales / Support",
  content_editor: "Content Editor",
};
export const SCOPED_ROLES = ["division_manager", "sales_support"];
export const DIVISION_CODES = { prints: "PR", multimedia: "MM", apparel: "AP", aid: "AD", group: "GR" };
export const REQUEST_STATUS = {
  new: "New",
  contacted: "Contacted",
  quoted: "Quoted",
  accepted: "Accepted",
  converted: "Converted to order",
  lost: "Lost",
  closed: "Closed",
};
export const ORDER_STATUS = {
  confirmed: "Confirmed",
  awaiting_specs: "Awaiting specs or artwork",
  proof_sent: "Proof sent",
  proof_approved: "Proof approved",
  sizes_confirmed: "Sizes confirmed",
  sample_approved: "Sample approved",
  shoot_scheduled: "Shoot scheduled",
  editing: "Editing",
  client_review: "Client review",
  in_production: "In production",
  quality_check: "Quality check",
  ready: "Ready",
  delivered: "Delivered or collected",
  completed: "Completed",
  on_hold: "On hold",
  cancelled: "Cancelled",
};
// Which optional steps each division uses (the shared core is always available).
export const ORDER_FLOW = {
  core: ["confirmed", "awaiting_specs", "in_production", "quality_check", "ready", "delivered", "completed"],
  prints: [
    "confirmed",
    "awaiting_specs",
    "proof_sent",
    "proof_approved",
    "in_production",
    "quality_check",
    "ready",
    "delivered",
    "completed",
  ],
  apparel: [
    "confirmed",
    "awaiting_specs",
    "sizes_confirmed",
    "sample_approved",
    "in_production",
    "quality_check",
    "ready",
    "delivered",
    "completed",
  ],
  multimedia: ["confirmed", "awaiting_specs", "shoot_scheduled", "editing", "client_review", "delivered", "completed"],
};
export const QUOTE_STATUS = {
  draft: "Draft",
  pending_approval: "Awaiting approval",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  superseded: "Superseded",
};
export const ARTWORK_STATUS = {
  ready_files: "I have print-ready files",
  changes_needed: "I have files that need changes",
  layout_help: "I need layout help",
  full_design: "I need a full design",
  na: "Not applicable",
};
export const DELIVERY = { delivery: "Delivery", collection: "Collection from Kaduna" };
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const ALLOWED_EXT = ["pdf", "png", "jpg", "jpeg", "svg", "ai", "psd", "zip", "docx"];
export const DEFAULT_THRESHOLD = 50000;
export const EXPENSE_CATEGORIES = [
  "Outsourced printing",
  "Materials and supplies",
  "Job delivery and dispatch",
  "Operator and job labour",
  "Transport and delivery",
  "Utilities",
  "Phone and internet",
  "Rent",
  "Repairs and maintenance",
  "Marketing",
  "Professional fees",
  "Software and subscriptions",
  "Bank charges",
  "Aid and charity given",
  "Training",
  "Equipment",
  "Other",
];
export const AID_FUNDS = [
  "General",
  "Educational support",
  "Community development",
  "Humanitarian assistance",
  "Charitable initiatives",
];
export const EXPENSE_STATUS = {
  pending: "Awaiting approval",
  approved: "Approved",
  rejected: "Rejected",
  paid: "Paid",
};

export const JOB_TYPES = ["Full-time", "Part-time", "Contract", "Internship", "Volunteer"];
export const APP_STAGES = {
  new: "New",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  rejected: "Not selected",
};
