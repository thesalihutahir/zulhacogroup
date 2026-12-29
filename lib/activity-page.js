import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { activityRow, detailText } from "@/lib/core/activity-text.js";

/** The latest 200 activity entries in plain words. Returns { denied } without activity:view. */
export async function loadActivity(staff) {
  if (!can(staff, "activity:view")) return { denied: true };
  const s = await db().collection("activity").orderBy("at", "desc").limit(200).get();
  return { rows: s.docs.map(snap).map(activityRow) };
}

// What ActivityList.jsx writes in the browser, for the app.
export const actionWords = (k = "") =>
  k
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_.]/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

/** One activity row with the list time, the full time and the detail lines written out. */
export function activityForApp(r) {
  return {
    ...r,
    when: r.at
      ? new Date(r.at).toLocaleString("en-GB", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Africa/Lagos",
        })
      : "",
    whenFull: r.at
      ? new Date(r.at).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "medium", timeZone: "Africa/Lagos" })
      : "Unknown",
    actionText: actionWords(r.action || ""),
    record: r.ref?.ref || r.ref?.label || null,
    lines: Object.entries(r.detail || {})
      .map(([k, v]) => [actionWords(k), detailText(k, v)])
      .filter(([, v]) => v),
  };
}
