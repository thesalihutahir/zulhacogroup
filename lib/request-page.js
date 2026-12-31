// Everything the request page shows, loaded once for the website page (/admin/jobs/[id])
// and the Android app (/api/app/requests/[id]), so both show the same thing.
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { can as coreCan, normalizeStaff } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { listStaff } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { loadRequest } from "@/lib/api";
import { FORM_FIELDS } from "@/lib/forms";
import { withoutCost } from "@/lib/core/pricing.js";
import { readItems } from "@/lib/core/pricing-form.js";

/** null when the request does not exist or this person may not see it. */
export async function loadRequestPage(staff, id) {
  const r = await loadRequest(id);
  if (!r) return null;
  // People who follow orders but not the request queue (the COO) may open a job once it has an order.
  if (!can(staff, "requests:view", r.division)) {
    if (!can(staff, "orders:view", r.division)) return null;
    const o = await db().collection("orders").where("requestId", "==", id).limit(1).get();
    if (o.empty) return null;
  }
  const settings = await getSettings();
  const [qs, os, ms, fs, team, pl] = await Promise.all([
    db().collection("quotes").where("requestId", "==", id).get(),
    db().collection("orders").where("requestId", "==", id).limit(1).get(),
    db().collection("requests").doc(id).collection("messages").get(),
    db().collection("files").where("requestId", "==", id).get(),
    listStaff(),
    can(staff, "quotes:create", r.division)
      ? db().collection("priceItems").where("division", "==", r.division).limit(500).get()
      : Promise.resolve({ docs: [] }),
  ]);
  const rules = settings.pricingRules || {};
  const priceList = readItems(pl.docs.map(snap), rules).map(({ createdAt, updatedAt, updatedBy, ...x }) =>
    withoutCost(x, rules)
  );
  const fields = FORM_FIELDS[r.division] || [];
  return {
    r,
    quotes: qs.docs.map(snap).sort((a, b) => b.version - a.version),
    order: os.empty ? null : snap(os.docs[0]),
    messages: ms.docs.map(snap).sort((a, b) => a.at - b.at),
    files: fs.docs.map(snap).sort((a, b) => a.createdAt - b.createdAt),
    priceList,
    label: (k) => fields.find((f) => f.key === k)?.label || k.charAt(0).toUpperCase() + k.slice(1),
    canWrite: can(staff, "requests:edit", r.division),
    showQuotes:
      can(staff, "quotes:create", r.division) ||
      can(staff, "quotes:approve", r.division) ||
      can(staff, "quotes:approve_executive") ||
      staff.director === true,
    canCreateQuote: can(staff, "quotes:create", r.division),
    tierLimit: Number(settings.quoteTier1Limit),
    pricingRules: rules,
    staffList: team
      .filter(
        (t) =>
          t.active !== false &&
          (t.uid === r.assignedTo ||
            coreCan(normalizeStaff(t.uid, t, protectedUid()), "requests:edit", r.division, staff.map))
      )
      .map((t) => ({ uid: t.uid, name: t.name || t.email })),
  };
}
