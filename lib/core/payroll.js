import { toMinor } from "./ledger.js";

/**
 * Pay calculation. Everything is in kobo. No tax or pension rates are built in:
 * your accountant sets deduction rules and income tax bands in the payroll settings.
 * config = { deductions: [{ id, label, kind: "percent"|"fixed", base: "gross"|"basic", value, side: "employee"|"employer", category: "tax"|"pension"|"other", reducesTax }],
 *            taxBands: [{ upTo: annual naira | null, rate: percent }] }
 */
export function incomeTax(monthlyTaxableMinor, bands) {
  if (!bands?.length || monthlyTaxableMinor <= 0) return 0;
  const annual = monthlyTaxableMinor * 12;
  let tax = 0,
    lower = 0;
  for (const b of bands) {
    const upper = b.upTo === null || b.upTo === undefined ? Infinity : toMinor(b.upTo);
    if (annual > lower) tax += (Math.min(annual, upper) - lower) * (Number(b.rate) / 100);
    lower = upper;
    if (annual <= upper) break;
  }
  return Math.round(tax / 12);
}
const rule = (r, gross, basic) =>
  r.kind === "fixed" ? toMinor(r.value) : Math.round(((r.base === "basic" ? basic : gross) * Number(r.value)) / 100);

/** adjustments: [{ label, amount (naira), kind: "earning"|"deduction", type?: "advance"|"other" }] */
export function calcPay({ basic, allowances = [], adjustments = [] }, config = {}) {
  const b = toMinor(basic),
    allow = allowances.reduce((s, a) => s + toMinor(a.amount), 0);
  const earn = adjustments.filter((a) => a.kind === "earning").reduce((s, a) => s + toMinor(a.amount), 0);
  const gross = b + allow + earn;
  const rules = config.deductions || [];
  const emp = rules
    .filter((r) => r.side !== "employer")
    .map((r) => ({
      label: r.label,
      category: r.category || "other",
      amount: Math.min(rule(r, gross, b), gross),
      reducesTax: !!r.reducesTax,
    }));
  const taxable = gross - emp.filter((d) => d.reducesTax).reduce((s, d) => s + d.amount, 0);
  const tax = incomeTax(taxable, config.taxBands);
  const adj = adjustments
    .filter((a) => a.kind === "deduction")
    .map((a) => ({ label: a.label, category: a.type === "advance" ? "advance" : "other", amount: toMinor(a.amount) }));
  const deductions = [
    ...emp.map(({ reducesTax, ...d }) => d),
    ...(tax ? [{ label: config.taxLabel || "Income tax", category: "tax", amount: tax }] : []),
    ...adj,
  ];
  const employer = rules
    .filter((r) => r.side === "employer")
    .map((r) => ({
      label: r.label,
      category: r.category === "pension" ? "pension" : "other",
      amount: rule(r, gross, b),
    }));
  const sumCat = (list, c) => list.filter((d) => d.category === c).reduce((s, d) => s + d.amount, 0);
  const totalDed = deductions.reduce((s, d) => s + d.amount, 0);
  return {
    gross,
    basic: b,
    deductions,
    employer,
    totalDeductions: totalDed,
    net: gross - totalDed,
    tax: sumCat(deductions, "tax"),
    pension: sumCat(deductions, "pension"),
    advance: sumCat(deductions, "advance"),
    other: sumCat(deductions, "other"),
    employerPension: sumCat(employer, "pension"),
    employerOther: sumCat(employer, "other"),
  };
}
export const runTotals = (lines) =>
  lines.reduce(
    (t, l) => ({
      gross: t.gross + l.calc.gross,
      deductions: t.deductions + l.calc.totalDeductions,
      net: t.net + l.calc.net,
      employer: t.employer + l.calc.employerPension + l.calc.employerOther,
    }),
    { gross: 0, deductions: 0, net: 0, employer: 0 }
  );
/** Approvals needed and whether this approver may add theirs. */
export function canApproveRun(run, uid, required = 2) {
  if (run.status !== "pending_approval") return { ok: false, reason: "This run is not waiting for approval." };
  if (run.createdByUid === uid) return { ok: false, reason: "You prepared this run, so you cannot approve it." };
  if ((run.approvals || []).some((a) => a.uid === uid))
    return { ok: false, reason: "You have already approved this run." };
  return { ok: true, completes: (run.approvals || []).length + 1 >= required };
}
export const csvEscape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
