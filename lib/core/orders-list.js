// The Orders list, shared by the website page (/admin/orders) and the Android app (/api/app/orders).
// Pure functions, so both show the same rows, filters and board columns.
import { ORDER_STATUS, ORDER_FLOW } from "../constants.js";

export const orderListRow = (o) => ({
  id: o.id,
  ref: o.ref,
  name: o.customer?.name || "",
  division: o.division,
  divisionLabel: o.divisionLabel,
  status: o.status,
  total: o.total,
  paid: o.paid,
  dueDate: o.dueDate || "",
});

export const DONE = ["completed", "cancelled"];

export function filterOrders(rows, { q = "", division = "", showDone = false } = {}) {
  const needle = q.toLowerCase();
  return rows.filter(
    (r) =>
      (showDone || !DONE.includes(r.status)) &&
      (!division || r.division === division) &&
      (!needle || `${r.ref} ${r.name}`.toLowerCase().includes(needle))
  );
}

/** Board columns for one division: its workflow, then On hold. */
export const boardColumns = (division) =>
  [...(ORDER_FLOW[division] || ORDER_FLOW.core), "on_hold"].map((id) => ({ id, label: ORDER_STATUS[id] }));

/** The division the board shows: the one chosen, else the first one present. */
export const boardDivision = (rows, division) => division || [...new Set(rows.map((r) => r.division))][0] || "prints";
