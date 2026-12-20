// The Requests list, shared by the website page (/admin/requests) and the Android app (/api/app/requests).
// Pure functions: no database, so both show the same rows and the same filters.
import { businessMinutesBetween } from "../hours.js";

export const REQUEST_SOURCE = {
  "walk-in": "Walk-in",
  phone: "Phone",
  whatsapp: "WhatsApp",
  website: "Website call-back",
  referral: "Referral",
  other: "Other",
};

/** "How did they reach us?" choices on the New request form. */
export const NEW_REQUEST_SOURCES = [
  ["walk-in", "Walk-in"],
  ["phone", "Phone call"],
  ["whatsapp", "WhatsApp"],
  ["website", "Website call-back"],
  ["referral", "Referral"],
  ["other", "Other"],
].map(([value, label]) => ({ value, label }));

export const SOURCE_OPTIONS = [
  { value: "", label: "All sources" },
  { value: "online", label: "Online (customer account)" },
  { value: "assisted", label: "Recorded by staff" },
  ...Object.entries(REQUEST_SOURCE).map(([value, label]) => ({ value, label })),
];

/** One row of the list. `waiting` is business minutes since a new request arrived with no reply yet. */
export function requestListRow(r, s, now = Date.now()) {
  return {
    id: r.id,
    ref: r.ref,
    source: r.assisted || r.createdByStaff ? r.source || "walk-in" : "online",
    name: r.contact?.name || "",
    phone: r.contact?.phone || "",
    division: r.division,
    divisionLabel: r.divisionLabel,
    serviceTitle: r.serviceTitle || "",
    status: r.status,
    assignedName: r.assignedName || "",
    createdMs: r.createdMs,
    waiting:
      r.status === "new" && !r.firstResponseAt
        ? Math.round(businessMinutesBetween(r.createdMs, now, s.schedule))
        : null,
    target: s.responseTargetMinutes,
    warn: s.warnAfterMinutes,
  };
}

/** Badge tone for the waiting time, as on the website. */
export const waitingTone = (r) => (r.waiting >= r.target ? "danger" : r.waiting >= r.warn ? "warning" : "success");

export function filterRequests(rows, { q = "", source = "", status = "", division = "" } = {}) {
  const needle = q.toLowerCase();
  return rows.filter(
    (r) =>
      (!source || (source === "assisted" ? r.source !== "online" : r.source === source)) &&
      (!status || r.status === status) &&
      (!division || r.division === division) &&
      (!needle || `${r.ref} ${r.name} ${r.phone} ${r.serviceTitle}`.toLowerCase().includes(needle))
  );
}
