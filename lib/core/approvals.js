import { can, hasRole, isSuper } from "./roles.js";

export const DEFAULT_TIER_LIMIT = 50_000_000;

/** How many approvals does a quote of this size need? */
export function approvalRequirement(total, settings = {}) {
  const limit = Number(settings.quoteTier1Limit ?? DEFAULT_TIER_LIMIT);
  return Number(total) <= limit ? { levels: 1, limit } : { levels: 2, limit };
}
/**
 * Try to add `actor`'s approval to a quote.
 * Up to the limit: one approval from anyone holding quotes:approve for the division.
 * Above it: two different people among those holding quotes:approve_executive (CEO, CFO, Super Admin).
 */
export function evaluateApproval({ quote, division, actor, settings = {}, map }) {
  const req = approvalRequirement(quote.total, settings);
  const existing = quote.approvals || [];
  if (existing.some((a) => a.uid === actor.uid)) return { ok: false, reason: "You have already approved this quote." };
  if (req.levels === 1) {
    if (!can(actor, "quotes:approve", division, map)) return { ok: false, reason: "You cannot approve quotes for this division." };
    return { ok: true, completes: true, req };
  }
  if (!can(actor, "quotes:approve_executive", null, map)) return { ok: false, reason: "Quotes above the limit need two executive approvals (CEO, CFO or Super Admin)." };
  if (quote.createdBy === actor.uid && !settings.allowSelfApproval) return { ok: false, reason: "You cannot approve a quote you created. Another executive must." };
  return { ok: true, completes: existing.length + 1 >= 2, req };
}
export const roleOfApprover = (a) => (isSuper(a) ? "super_admin" : hasRole(a, "ceo") ? "ceo" : hasRole(a, "cfo") ? "cfo" : "approver");
