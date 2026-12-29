// The Jobs list for the website (/admin/jobs) and the Android app (/api/app/jobs).
import { listRequests, listOrders } from "@/lib/queries";
import { db } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { loadLeads } from "@/lib/leads";
import { divisions } from "@/lib/content";
import { jobRows } from "@/lib/core/jobs-list.js";
import { handoverCard } from "@/lib/counter";
import { loadNewRequest } from "@/lib/new-request-page";
import { loadPricing } from "@/lib/pricing-page";
import { withoutCost } from "@/lib/core/pricing.js";

export const mayHandOver = (staff) => can(staff, "orders:handover") || can(staff, "orders:edit");

/** Every job this person may see, the website call-backs waiting, and what they may do from the list. */
export async function loadJobs(staff) {
  const sees = { requests: can(staff, "requests:view"), orders: can(staff, "orders:view") };
  const [requests, orders, leads] = await Promise.all([
    sees.requests ? listRequests(staff) : [],
    sees.orders ? listOrders(staff) : [],
    sees.requests ? loadLeads(staff) : [],
  ]);
  return {
    rows: jobRows(requests, orders),
    leads,
    divisions: divisions.map((d) => ({ slug: d.slug, name: d.name })),
    canCreate: can(staff, "requests:create"),
    canHandOver: mayHandOver(staff),
  };
}

const mayPay = (staff) => can(staff, "payments:take") || can(staff, "payments:record");

/** What the Hand over screen needs: the jobs waiting to be collected, for when there is no code. */
export async function loadHandOver(staff) {
  const ready = mayHandOver(staff)
    ? (await listOrders(staff))
        .filter((o) => ["ready", "delivered"].includes(o.status))
        .filter((o) => can(staff, "orders:handover", o.division) || can(staff, "orders:edit", o.division))
        .map(handoverCard)
    : [];
  return { ready, me: staff.name || staff.email, canPay: mayPay(staff) };
}

/** What the New job screen needs: divisions, the price list with its rules, and who it is for, when already known. */
export async function loadNewJob(staff, leadId = "", customerId = "", known = null) {
  const [{ divisions: list, lead }, pricing, cust] = await Promise.all([
    loadNewRequest(staff, leadId),
    loadPricing(staff),
    customerId && can(staff, "customers:view") ? db().collection("customers").doc(customerId).get() : null,
  ]);
  const c = cust?.exists ? cust.data() : known; // `known`: a name and email from Email, for someone new
  return {
    customer: c && {
      name: c.name || "",
      phone: c.phone || "",
      email: c.email || "",
      organisation: c.organisation || "",
    },
    divisions: list,
    lead,
    // Costs are for the Prices page only.
    priceList: (pricing?.items || []).map((x) => ("cost" in x ? withoutCost(x, pricing.rules) : x)),
    rules: pricing?.rules || {},
    canPrice: can(staff, "quotes:create"),
    canPay: mayPay(staff),
  };
}
