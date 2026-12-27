// One job, from request to handover, as a few plain steps. Pure, so the website, the client's account,
// the admin job page and the Android app all agree on where a job is.

/** The steps everyone sees, in order. */
export const JOB_STEPS = [
  { id: "request", label: "Request" },
  { id: "quote", label: "Quote" },
  { id: "payment", label: "Payment" },
  { id: "design", label: "Design" },
  { id: "production", label: "In Production" },
  { id: "ready", label: "Ready" },
  { id: "done", label: "Done" },
];
export const STEP_IDS = JOB_STEPS.map((s) => s.id);

// Order statuses (old and new) grouped by step.
const DESIGN = [
  "awaiting_specs",
  "proof_sent",
  "proof_approved",
  "sizes_confirmed",
  "sample_approved",
  "shoot_scheduled",
  "editing",
  "client_review",
];
const PRODUCTION = ["in_production", "quality_check"];
const READY = ["ready", "delivered"];

/** Request statuses that mean the job was dropped before an order. */
export const REQUEST_STOPPED = ["lost", "closed"];
/** Request statuses still waiting on Sales (counted as "open" for assignment). */
export const REQUEST_OPEN = ["new", "contacted", "quoted", "accepted"];
/** Order statuses still waiting on production (counted as "open" for assignment). */
export const ORDER_OPEN = ["confirmed", ...DESIGN, ...PRODUCTION, "ready", "on_hold"];

/**
 * Where a job is. request: the request; order: its order or null.
 * Returns { step: id, index, stopped, held }.
 * Before an order: "request" until a price is sent, then "quote".
 * An order still on "confirmed" counts as paid-for (Design) once any money is in: old jobs moved by hand.
 */
export function jobStep(request, order) {
  let step;
  if (!order) step = ["new", "contacted"].includes(request?.status) ? "request" : "quote";
  else if (order.status === "confirmed") step = Number(order.paid) > 0 ? "design" : "payment";
  else if (DESIGN.includes(order.status)) step = "design";
  else if (PRODUCTION.includes(order.status)) step = "production";
  else if (READY.includes(order.status)) step = "ready";
  else if (order.status === "completed") step = "done";
  else step = order.history?.length ? stepBeforeHold(order) : "payment";
  return {
    step,
    index: STEP_IDS.indexOf(step),
    stopped: order ? order.status === "cancelled" : REQUEST_STOPPED.includes(request?.status),
    held: order?.status === "on_hold",
  };
}
// On hold or cancelled: show the step the job had reached.
function stepBeforeHold(order) {
  const last = [...order.history].reverse().find((h) => h.to && !["on_hold", "cancelled"].includes(h.to));
  return last ? jobStep(null, { ...order, status: last.to, history: [] }).step : "payment";
}

/** What the client is waiting for, or has to do, at each step (plain words for the account page). */
export const CLIENT_HINT = {
  request: "We have your request and are preparing your quote.",
  quote: "Check your quote and accept it to go on.",
  payment: "Pay the invoice to start the work.",
  design: "We are preparing your design. You will approve it before we produce.",
  production: "Your job is being produced.",
  ready: "Your job is ready. Show your collection code, or confirm once you have received it.",
  done: "Done. Thank you.",
};

/** Money still owed on an order (never below zero). */
export const owedOn = (order) =>
  Math.max(0, Math.round(((Number(order?.total) || 0) - (Number(order?.paid) || 0)) * 100) / 100);

/**
 * The person with the fewest open jobs; ties go to whoever has waited longest since their last job, then by name.
 * people: [{uid, name}], open: {uid: count}, last: {uid: ms of last assignment}.
 */
export function leastBusy(people, open = {}, last = {}) {
  if (!people.length) return null;
  return [...people].sort(
    (a, b) =>
      (open[a.uid] || 0) - (open[b.uid] || 0) ||
      (last[a.uid] || 0) - (last[b.uid] || 0) ||
      String(a.name || "").localeCompare(String(b.name || ""))
  )[0];
}
