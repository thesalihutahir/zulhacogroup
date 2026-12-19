/** Automatic job pricing. Pure functions, used by the price list screen, the quote editor and the server.
 *  Price = job cost × (1 + overheads) × (1 + profit). Job cost = (materials + labour + chosen options) × quantity + setup.
 *  All amounts are in naira. The pricing rules come from Settings (Pricing page) and fall back to DEFAULT_PRICING_RULES,
 *  the directors' draft rules. Every number here can be changed there; nothing is fixed in code. */

/** The directors' draft money rules (December 2026). Editable on the Pricing page. */
export const DEFAULT_PRICING_RULES = Object.freeze({
  overheadPct: 10, // added on top of job cost for rent, power, data
  profitPct: 30, // added on top of cost plus overheads
  floorPct: 25, // lowest price = job cost + this %. Below it needs both directors and a reason.
  marketFlagPct: 15, // warn when the price is this % above the market price
  minMarginPct: null, // optional warning when profit is below this % of the price
  unitTiers: [
    { under: 1000, step: 10 },
    { under: 10000, step: 50 },
    { under: null, step: 100 },
  ],
  roundTotalTo: 500, // the job total is rounded up to this. 0 = round the unit price by the tiers instead.
  urgentPct: 20, // jobs needed in under 48 hours
  designMin: 5000, // design is its own line, never less than this
  quoteValidDays: 7,
  depositPct: 70, // paid before any supplier is paid
  fullUpfrontUnder: 50000, // jobs below this are paid in full first
});

const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? x : 0;
};
const r2 = (x) => Math.round(x * 100) / 100;
const has = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

/** Settings rules merged over the defaults. Unknown or empty values keep the default. */
export function pricingRules(saved = {}) {
  const out = { ...DEFAULT_PRICING_RULES, unitTiers: DEFAULT_PRICING_RULES.unitTiers.map((t) => ({ ...t })) };
  for (const [k, v] of Object.entries(saved || {})) {
    if (k === "unitTiers") {
      if (Array.isArray(v) && v.length) out.unitTiers = v.map((t) => ({ under: has(t.under) ? Number(t.under) : null, step: n(t.step) || 1 }));
    } else if (k === "minMarginPct") out.minMarginPct = has(v) ? Number(v) : null;
    else if (k in out && has(v)) out[k] = Number(v);
  }
  return out;
}

/** Round up to the next step (₦1, ₦5, ₦10 …). Never rounds down, so profit is never lost to rounding. */
export const roundUp = (x, step = 1) => (step > 0 ? Math.ceil(r2(x) / step - 1e-9) * step : r2(x));

/** The rounding step for one unit price, from the tiers (₦10 under 1,000; ₦50 under 10,000; ₦100 above). */
export function tierStep(unit, tiers = DEFAULT_PRICING_RULES.unitTiers) {
  for (const t of tiers) if (t.under === null || unit < t.under) return n(t.step) || 1;
  return 1;
}

/** The lowest price anyone but both directors may agree: job cost + floorPct. */
export const floorPrice = (direct, rules = DEFAULT_PRICING_RULES) => roundUp(n(direct) * (1 + n(rules.floorPct) / 100), 1);

/** How much the customer pays before work starts: everything under fullUpfrontUnder, otherwise depositPct. */
export function depositDue(total, rules = DEFAULT_PRICING_RULES) {
  const t = n(total);
  if (!t) return 0;
  if (n(rules.fullUpfrontUnder) && t < n(rules.fullUpfrontUnder)) return t;
  return Math.min(t, roundUp((t * n(rules.depositPct)) / 100, 1));
}

/**
 * price(item, qty, { options, rules, urgent, design })
 * item: { materialPerUnit, labourPerUnit, setupCost, overheadPct?, profitPct?, marketPerUnit, minQty, options:[{label, costPerUnit}] }
 *   An item's own overheadPct / profitPct win; leave them empty to use the rules.
 * options: indexes of item.options the customer chose. urgent: under 48 hours. design: design fee asked (0 = no design).
 * rules: saved settings (merged over the defaults).
 */
export function price(item, qty, { options = [], rules: saved = {}, urgent = false, design = 0 } = {}) {
  const rules = pricingRules(saved);
  const q = Math.max(0, Math.floor(Number(qty) || 0));
  const chosen = options.map((i) => item.options?.[i]).filter(Boolean);
  const optionsPerUnit = chosen.reduce((t, o) => t + n(o.costPerUnit), 0);
  const perUnit = n(item.materialPerUnit) + n(item.labourPerUnit) + optionsPerUnit;
  const materials = n(item.materialPerUnit) * q,
    labour = n(item.labourPerUnit) * q,
    extras = optionsPerUnit * q,
    setup = q ? n(item.setupCost) : 0;
  const direct = materials + labour + extras + setup;
  const overheadPct = has(item.overheadPct) && item.overheadPct !== 0 ? n(item.overheadPct) : rules.overheadPct;
  const profitPct = has(item.profitPct) && item.profitPct !== 0 ? n(item.profitPct) : rules.profitPct;
  const overheads = (direct * overheadPct) / 100;
  const cost = direct + overheads;
  let target = cost * (1 + profitPct / 100);
  const urgentAdd = urgent ? (target * n(rules.urgentPct)) / 100 : 0;
  target += urgentAdd;

  let unitPrice = 0,
    total = 0;
  if (q) {
    if (n(rules.roundTotalTo)) {
      // Round the whole job up to the step; the unit price is that total shared out, rounded up to the naira.
      unitPrice = roundUp(roundUp(target, n(rules.roundTotalTo)) / q, 1);
    } else unitPrice = roundUp(target / q, tierStep(target / q, rules.unitTiers));
    total = r2(unitPrice * q);
  }
  const floor = q ? floorPrice(direct, rules) : 0;
  const designFee = n(design) ? Math.max(n(design), n(rules.designMin)) : 0;
  const profit = r2(total - cost);
  const marginPct = total ? r2((profit / total) * 100) : 0;
  const market = n(item.marketPerUnit) * q;
  const vsMarketPct = market ? r2(((total - market) / market) * 100) : null;
  const jobTotal = r2(total + designFee);
  const warnings = [];
  if (q && n(item.minQty) && q < n(item.minQty)) warnings.push(`The smallest order for this is ${n(item.minQty)}.`);
  if (q && rules.minMarginPct !== null && marginPct < rules.minMarginPct)
    warnings.push(`Margin ${marginPct}% is below the ${rules.minMarginPct}% minimum.`);
  if (vsMarketPct !== null && vsMarketPct > n(rules.marketFlagPct))
    warnings.push(`This is ${vsMarketPct}% above the market price you set. Check before sending; the price is not cut for you.`);
  if (vsMarketPct !== null && vsMarketPct < -25)
    warnings.push(`This is ${Math.abs(vsMarketPct)}% below the market price you set. Check the costs.`);
  return {
    qty: q,
    perUnitCost: r2(perUnit),
    breakdown: {
      materials: r2(materials),
      labour: r2(labour),
      options: r2(extras),
      setup: r2(setup),
      overheads: r2(overheads),
      urgent: r2(urgentAdd),
    },
    direct: r2(direct),
    overheadPct,
    profitPct,
    cost: r2(cost),
    unitPrice,
    total,
    floor,
    floorUnit: q ? roundUp(floor / q, 0.01) : 0,
    designFee,
    jobTotal,
    deposit: depositDue(jobTotal, rules),
    urgent: !!urgent,
    profit,
    marginPct,
    market: market ? r2(market) : null,
    vsMarketPct,
    optionLabels: chosen.map((o) => o.label),
    warnings,
  };
}

/** The lines a priced job adds to a quote. Each carries its list and floor price so the server can check overrides. */
export const quoteLines = (item, p) => {
  const lines = [
    {
      description: [item.name, ...p.optionLabels, ...(p.urgent ? ["urgent (under 48 hours)"] : [])].join(", "),
      qty: p.qty,
      unitPrice: p.unitPrice,
      listUnitPrice: p.unitPrice,
      floorUnitPrice: p.floorUnit,
    },
  ];
  if (p.designFee)
    lines.push({ description: "Design", qty: 1, unitPrice: p.designFee, listUnitPrice: p.designFee, floorUnitPrice: p.designFee });
  return lines;
};
/** Kept for callers that add one line. */
export const quoteLine = (item, p) => {
  const { description, qty, unitPrice } = quoteLines(item, p)[0];
  return { description, qty, unitPrice };
};

/**
 * Who must agree to a quote line priced below its list price.
 * none: at or above list. director: below list, at or above floor (either director).
 * both: below floor (both directors and a written reason).
 */
export function overrideNeeded(line) {
  const list = Number(line?.listUnitPrice),
    floor = Number(line?.floorUnitPrice),
    unit = Number(line?.unitPrice);
  if (!Number.isFinite(list) || !(list > 0) || !Number.isFinite(unit)) return "none";
  if (unit >= list - 1e-9) return "none";
  if (Number.isFinite(floor) && unit < floor - 1e-9) return "both";
  return "director";
}
