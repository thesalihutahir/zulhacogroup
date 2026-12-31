// One page per job (decided 21 Dec 2026): the request, its quotes, the order, money, files, chat and history
// together, with the step the job is on. The website job page (/admin/jobs/[id]) and the app use this.
import { can } from "@/lib/rbac";
import { loadRequestPage } from "@/lib/request-page";
import { loadOrderPage } from "@/lib/order-page";
import { jobStep, owedOn, JOB_STEPS } from "@/lib/core/job-flow.js";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { quoteUrl } from "@/lib/counter";
import { depositDue, pricingRules } from "@/lib/core/pricing.js";
import { askedLine } from "@/lib/core/request-form.js";
import { itemsSummary } from "@/lib/core/jobs-list.js";

/** null when the job does not exist or this person may not see it. */
export async function loadJobPage(staff, requestId) {
  const req = await loadRequestPage(staff, requestId);
  if (!req) return null;
  const ord = req.order ? await loadOrderPage(staff, req.order.id) : null;
  const o = ord?.o || req.order || null;
  const at = jobStep(req.r, o);
  const history = [
    ...(req.r.history || []).map((h) => ({ ...h, label: h.to ? REQUEST_STATUS[h.to] || h.to : "" })),
    ...(o?.history || []).map((h) => ({ ...h, label: h.to ? ORDER_STATUS[h.to] || h.to : "" })),
  ].sort((a, b) => (b.at || 0) - (a.at || 0));
  const division = req.r.division;
  // The price the customer is thinking about, with a link they can open without an account.
  const out = o ? null : req.quotes.find((q) => q.status === "sent");
  return {
    ...req,
    order: o,
    orderPage: ord,
    // What the customer picked starts the first price staff give them.
    asked: req.quotes.length || o ? null : askedLine(req.r, req.priceList, req.pricingRules),
    step: at,
    steps: JOB_STEPS,
    owed: o ? owedOn(o) : 0,
    startAmount: o ? depositDue(o.total, pricingRules(req.pricingRules)) : 0,
    quoteOut: out
      ? {
          id: out.id,
          total: out.total,
          what: itemsSummary(out.items),
          link: quoteUrl(req.r),
          name: (req.r.contact?.name || "").split(" ")[0],
          phone: req.r.contact?.phone || "",
        }
      : null,
    history,
    proofs: req.files.filter((f) => f.kind === "proof"),
    can: {
      quote: can(staff, "quotes:create", division),
      produce: can(staff, "orders:edit", division),
      chat: can(staff, "requests:edit", division) || can(staff, "orders:edit", division),
      assign: can(staff, "requests:edit", division),
      pay: can(staff, "payments:take", division) || can(staff, "payments:record", division),
      handover: !!ord?.canHandOver,
      director: staff.director === true && staff.active !== false,
    },
  };
}
