import "server-only";
import { can, visibleDivisions } from "@/lib/rbac";
import { loadBalances } from "@/lib/ledger";
import { currentMonth } from "@/lib/core/metrics.js";
import { incomeView } from "@/lib/core/income-view.js";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";

const CAPS = ["finance:reports_view", "finance:ledger_view"];
/** The divisions whose figures this person sees: null for all of them, [] for none. */
export function figuresFor(staff) {
  const seen = CAPS.filter((c) => can(staff, c)).map((c) => visibleDivisions(staff, c));
  return seen.includes(null) ? null : [...new Set(seen.flat())];
}

/** Income and expenses, for the website and the app. null: not for this person. */
export async function loadIncome(staff, period = "") {
  const divisions = figuresFor(staff),
    settings = await getSettings();
  if (!moduleOn(settings, "finance") || (divisions && !divisions.length)) return null;
  return {
    ...incomeView(await loadBalances(), { now: currentMonth(), period, divisions }),
    canAdd: moduleOn(settings, "expenses") && can(staff, "finance:expenses_submit"),
  };
}
