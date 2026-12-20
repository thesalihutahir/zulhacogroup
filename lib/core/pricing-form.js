// The Pricing page's forms and the worked-out price as shown on screen. Shared by the website (PricingView,
// PriceCalculator) and the app routes (/api/app/pricing, /api/app/price) so both show the same thing.
import { pricingRules } from "./pricing.js";
import { naira } from "../format.js";

const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
const opt = (v) => (String(v ?? "").trim() === "" ? null : num(v));

/** Rules form: [key, label, hint]. */
export const RULE_FIELDS = [
  ["overheadPct", "Overheads (%)", "Added on top of the job cost for rent, power and data."],
  ["profitPct", "Profit (%)", "Added on top of cost plus overheads."],
  [
    "floorPct",
    "Lowest price: job cost plus (%)",
    "Either director may lower a price down to this. Below it needs both directors and a reason.",
  ],
  ["marketFlagPct", "Warn when above market by (%)", "The price is flagged, never cut automatically."],
  ["minMarginPct", "Warn when profit is below (% of price)", "Leave empty for no warning."],
  ["roundTotalTo", "Round the job total up to (₦)", "0 rounds the unit price by the steps below instead."],
  ["urgentPct", "Urgent jobs, under 48 hours (+%)", ""],
  ["designMin", "Smallest design fee (₦)", "Design is always its own line."],
  ["quoteValidDays", "Quotes are valid for (days)", ""],
  ["depositPct", "Deposit before any supplier is paid (%)", ""],
  ["fullUpfrontUnder", "Paid in full first when the job is under (₦)", ""],
];

/** Every rule as text, tiers as rows, ready for the form. */
export const rulesForm = (saved) => {
  const r = pricingRules(saved);
  return {
    ...Object.fromEntries(RULE_FIELDS.map(([k]) => [k, r[k] === null ? "" : String(r[k])])),
    tiers: r.unitTiers.map((t) => ({ under: t.under === null ? "" : String(t.under), step: String(t.step) })),
  };
};

/** The rules form back to stored rules. */
export const rulesFromForm = (rf) => ({
  ...Object.fromEntries(RULE_FIELDS.map(([k]) => [k, num(rf[k])])),
  minMarginPct: opt(rf.minMarginPct),
  quoteValidDays: Math.max(1, Math.round(num(rf.quoteValidDays))),
  unitTiers: (rf.tiers || []).map((t) => ({ under: opt(t.under), step: Math.max(1, num(t.step)) })),
});

export const blankItem = (division) => ({
  name: "",
  division,
  category: "",
  unit: "pcs",
  materialPerUnit: "",
  labourPerUnit: "",
  setupCost: "",
  overheadPct: "",
  profitPct: "",
  marketPerUnit: "",
  minQty: "",
  options: [],
  notes: "",
  active: true,
});

/** The product form (text fields) to a stored product. */
export const asItem = (f) => ({
  name: String(f.name || "").trim(),
  division: f.division,
  category: String(f.category || "").trim(),
  unit: String(f.unit || "").trim() || "pcs",
  materialPerUnit: num(f.materialPerUnit),
  labourPerUnit: num(f.labourPerUnit),
  setupCost: num(f.setupCost),
  overheadPct: opt(f.overheadPct),
  profitPct: opt(f.profitPct),
  marketPerUnit: String(f.marketPerUnit ?? "").trim() === "" ? null : num(f.marketPerUnit),
  minQty: Math.round(num(f.minQty)),
  options: (f.options || [])
    .filter((o) => String(o.label).trim())
    .map((o) => ({ label: String(o.label).trim(), costPerUnit: num(o.costPerUnit) })),
  notes: f.notes || "",
  active: f.active !== false,
});

/** The quantity a product's list row is priced at. */
export const sampleQty = (it) => Math.max(it.minQty || 0, 100);

const ROWS = [
  ["materials", "Materials"],
  ["labour", "Labour"],
  ["options", "Extras"],
  ["setup", "Setup"],
  ["overheads", "Overheads"],
  ["urgent", "Urgent (under 48 hours)"],
];

/** A worked-out price (lib/core/pricing.js `price`) as the calculator shows it. */
export function priceView(p) {
  return {
    rows: ROWS.filter(([k]) => p.breakdown[k]).map(([k, label]) => ({ label, value: naira(p.breakdown[k]) })),
    cost: naira(p.cost),
    profitLabel: `Profit (${p.marginPct}% of the price)`,
    profit: naira(p.profit),
    each: `${naira(p.unitPrice)} each × ${p.qty}`,
    total: naira(p.total),
    design: p.designFee > 0 ? naira(p.designFee) : null,
    floor: `Lowest price: ${naira(p.floor)} (${naira(p.floorUnit)} each). Only a director may go lower than the list price, and only both directors, with a reason, below this.`,
    deposit:
      p.deposit >= p.jobTotal
        ? `Paid in full before work starts: ${naira(p.jobTotal)}.`
        : `Deposit before any supplier is paid: ${naira(p.deposit)} of ${naira(p.jobTotal)}.`,
    market:
      p.market !== null
        ? `Market price for this quantity: ${naira(p.market)} (${p.vsMarketPct > 0 ? "+" : ""}${p.vsMarketPct}%)`
        : null,
    warnings: p.warnings,
  };
}

/** A product's list row: the line under its name and its price at the sample quantity. */
export function productRow(it, p) {
  return {
    subtitle: `${it.category ? `${it.category} · ` : ""}cost ${naira(p.perUnitCost)} per ${it.unit} · profit ${p.profitPct}%`,
    total: naira(p.total),
    forQty: `for ${p.qty} ${it.unit}`,
  };
}
