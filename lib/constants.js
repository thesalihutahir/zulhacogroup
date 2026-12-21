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
  confirmed: "Waiting for payment",
  awaiting_specs: "Design and files",
  proof_sent: "Proof sent to client",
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
  completed: "Done",
  on_hold: "On hold",
  cancelled: "Cancelled",
};
// One simple path for every division (decided 21 Dec 2026). The system moves most steps by itself:
// payment -> Design, client approves the proof -> In production, handover or the client's confirmation -> Done.
// Older statuses above stay readable for jobs that used them.
const FLOW = ["confirmed", "awaiting_specs", "proof_sent", "in_production", "ready", "completed"];
export const ORDER_FLOW = { core: FLOW, prints: FLOW, apparel: FLOW, multimedia: FLOW };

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
