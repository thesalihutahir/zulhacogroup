import { can, hasRole } from "./roles.js";

export const DEFAULT_TIER_LIMIT = 50_000_000;

/** How many approvals does a quote of this size need? */
export function approvalRequirement(total, settings = {}) {
  const limit = Number(settings.quoteTier1Limit ?? DEFAULT_TIER_LIMIT);
  return Number(total) <= limit ? { levels: 1, limit } : { levels: 2, limit };
}
/**
 * Try to add `actor`'s approval to a quote.
 * Up to the limit: one approval from anyone holding quotes:approve for the division.
 * Above it: two different people among those holding quotes:approve_executive (CEO and CFO).
 */
export function evaluateApproval({ quote, division, actor, settings = {}, map }) {
  const req = approvalRequirement(quote.total, settings);
  const existing = quote.approvals || [];
  if (existing.some((a) => a.uid === actor.uid)) return { ok: false, reason: "You have already approved this quote." };
  if (req.levels === 1) {
    if (!can(actor, "quotes:approve", division, map))
      return { ok: false, reason: "You cannot approve quotes for this division." };
    return { ok: true, completes: true, req };
  }
  if (!can(actor, "quotes:approve_executive", null, map))
    return { ok: false, reason: "Quotes above the limit need two executive approvals (CEO and CFO)." };
  if (quote.createdBy === actor.uid && !settings.allowSelfApproval)
    return { ok: false, reason: "You cannot approve a quote you created. Another executive must." };
  return { ok: true, completes: existing.length + 1 >= 2, req };
}
export const roleOfApprover = (a) => (hasRole(a, "ceo") ? "ceo" : hasRole(a, "cfo") ? "cfo" : "approver");

/**
 * Price cuts on a quote (the directors' rule): below the list price needs a director; below the floor needs both
 * directors and a written reason. Nobody else may agree a cut. While no director is set up yet, the rule waits
 * (activeDirectors 0) and the ordinary approval applies.
 * need: "none" | "director" | "both" (the strictest line). approvals: those already given ({uid, director}).
 */
export function overrideStatus({ need = "none", approvals = [], actor, activeDirectors = 0, reason = "" }) {
  if (need === "none" || !activeDirectors) return { met: true };
  const dirs = new Set(approvals.filter((a) => a.director).map((a) => a.uid));
  if (actor?.director === true && actor.active !== false) dirs.add(actor.uid);
  if (need === "director")
    return dirs.size >= 1
      ? { met: true }
      : { met: false, message: "This quote is priced below the list price, so a director must approve it." };
  if (!String(reason || "").trim())
    return { met: false, blocked: true, message: "This quote is below the lowest price. Write the reason on the quote first." };
  const want = Math.min(2, activeDirectors);
  return dirs.size >= want
    ? { met: true }
    : {
        met: false,
        message: `This quote is below the lowest price, so both directors must approve it (${dirs.size} of ${want} so far).`,
      };
}
export const NEED_ORDER = { none: 0, director: 1, both: 2 };
export const strictest = (needs) => needs.reduce((a, b) => (NEED_ORDER[b] > NEED_ORDER[a] ? b : a), "none");

/** The directors' draft spending limits (December 2026). Editable in Settings > Approvals. */
export const DEFAULT_SPEND_LIMITS = Object.freeze({ eitherDirectorUpTo: 50000, cfoUpTo: 250000 });
/** Spending that is always both directors' decision, whatever the amount (by board resolution). */
export const BOTH_DIRECTORS_CATEGORIES = ["Equipment"];

/** Who must approve a payment: "director" (either), "cfo" (CEO told), or "both" directors. */
export function spendStep(expense, limits = {}) {
  const l = { ...DEFAULT_SPEND_LIMITS, ...Object.fromEntries(Object.entries(limits || {}).filter(([, v]) => Number(v) >= 0)) };
  if (BOTH_DIRECTORS_CATEGORIES.includes(expense.category)) return "both";
  const a = Number(expense.amount) || 0;
  if (a <= Number(l.eitherDirectorUpTo)) return "director";
  if (a <= Number(l.cfoUpTo)) return "cfo";
  return "both";
}
export const SPEND_STEP_TEXT = {
  director: "Either director approves.",
  cfo: "The CFO approves; the CEO is told.",
  both: "Both directors must approve.",
};

/**
 * Try to add actor's approval to an expense.
 * While no director is set up (activeDirectors 0) the older rule stands: one person holding finance:expenses_approve.
 * `canApprove` = actor holds finance:expenses_approve for the division (checked by the caller).
 */
export function evaluateSpend({ expense, actor, activeDirectors = 0, limits, canApprove = false }) {
  if (expense.submittedBy === actor.uid) return { ok: false, reason: "You cannot approve your own expense request." };
  const existing = expense.approvals || [];
  if (existing.some((a) => a.uid === actor.uid)) return { ok: false, reason: "You have already approved this." };
  if (!activeDirectors)
    return canApprove
      ? { ok: true, completes: true, step: "any" }
      : { ok: false, reason: "You cannot approve expenses for this division." };
  const step = spendStep(expense, limits);
  const isDirector = actor.director === true && actor.active !== false;
  if (step === "director")
    return isDirector ? { ok: true, completes: true, step } : { ok: false, reason: SPEND_STEP_TEXT.director };
  if (step === "cfo")
    return hasRole(actor, "cfo") ? { ok: true, completes: true, step } : { ok: false, reason: SPEND_STEP_TEXT.cfo };
  if (!isDirector) return { ok: false, reason: SPEND_STEP_TEXT.both };
  const dirs = existing.filter((a) => a.director).length + 1;
  return { ok: true, completes: dirs >= Math.min(2, activeDirectors), step };
}
