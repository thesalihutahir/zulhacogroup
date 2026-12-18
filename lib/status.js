// One place that decides which colour each status uses (matches the approved status colour system).
const REQUEST = {
  new: "info",
  contacted: "warning",
  quoted: "primary",
  accepted: "success",
  converted: "success",
  lost: "neutral",
  closed: "neutral",
};
const ORDER = {
  confirmed: "info",
  awaiting_specs: "warning",
  proof_sent: "primary",
  proof_approved: "success",
  sizes_confirmed: "success",
  sample_approved: "success",
  shoot_scheduled: "info",
  editing: "primary",
  client_review: "primary",
  in_production: "primary",
  quality_check: "warning",
  ready: "success",
  delivered: "success",
  completed: "success",
  on_hold: "warning",
  cancelled: "danger",
};
const QUOTE = {
  draft: "neutral",
  pending_approval: "warning",
  sent: "primary",
  accepted: "success",
  rejected: "danger",
  superseded: "neutral",
};
const INVOICE = { issued: "info", part_paid: "warning", paid: "success", void: "neutral" };
const FILE = { clean: "success", pending: "warning", infected: "danger", rejected: "danger" };
export const statusTone = (kind, s) =>
  ({ request: REQUEST, order: ORDER, quote: QUOTE, file: FILE, invoice: INVOICE })[kind]?.[s] || "neutral";
