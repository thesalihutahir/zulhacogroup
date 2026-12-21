import "server-only";
import { naira } from "@/lib/format";
import site from "@/lib/site.json";
import { activityForApp } from "@/lib/activity-page";

/** Division names as the dashboards write them ("Prints", ..., "General" for the Group). */
export const DIV = Object.fromEntries([
  ...site.divisions.map((d) => [d.slug, d.name.replace("Zulhaco ", "")]),
  ["group", "General"],
]);

/** A dashboard figure with its value written out the way the website's CountUp shows it. */
export const figureForApp = (f) => ({
  ...f,
  text:
    typeof f.value === "number" ? (f.format === "naira" ? naira(f.value) : f.value.toLocaleString("en-NG")) : f.value,
});

/** Dashboard panels with naira lists and activity times written out. */
export const panelsForApp = (panels) =>
  panels.map((p) =>
    p.body.kind === "list" && p.body.format === "naira"
      ? { ...p, body: { ...p.body, rows: p.body.rows.map((r) => ({ ...r, text: naira(r.value) })) } }
      : p.body.kind === "activity"
        ? { ...p, body: { ...p.body, rows: (p.body.rows || []).map(activityForApp) } }
        : p
  );
