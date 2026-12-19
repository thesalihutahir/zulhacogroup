/** Automatic job pricing. Pure functions, used by the price list screen, the quote editor and the server.
 *  Price = (direct cost + overheads) + profit on top. Direct cost = (materials + labour + chosen options) × quantity + setup.
 *  All amounts are in naira. The pricing rules (minimum margin, rounding) come from Settings and can be left empty. */

const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? x : 0;
};
const r2 = (x) => Math.round(x * 100) / 100;

/** Round a unit price up to the next step (₦1, ₦5, ₦10 …). Never rounds down, so profit is never lost to rounding. */
export const roundUp = (x, step = 1) => (step > 0 ? Math.ceil(r2(x) / step - 1e-9) * step : r2(x));

/**
 * price(item, qty, { options, rules })
 * item: { materialPerUnit, labourPerUnit, setupCost, overheadPct, profitPct, marketPerUnit, minQty, options:[{label, costPerUnit}] }
 * options: indexes of item.options the customer chose.
 * rules: { minMarginPct, unitRoundTo }
 */
export function price(item, qty, { options = [], rules = {} } = {}) {
  const q = Math.max(0, Math.floor(Number(qty) || 0));
  const chosen = options.map((i) => item.options?.[i]).filter(Boolean);
  const optionsPerUnit = chosen.reduce((t, o) => t + n(o.costPerUnit), 0);
  const perUnit = n(item.materialPerUnit) + n(item.labourPerUnit) + optionsPerUnit;
  const materials = n(item.materialPerUnit) * q,
    labour = n(item.labourPerUnit) * q,
    extras = optionsPerUnit * q,
    setup = q ? n(item.setupCost) : 0;
  const direct = materials + labour + extras + setup;
  const overheads = (direct * n(item.overheadPct)) / 100;
  const cost = direct + overheads;
  const target = cost * (1 + n(item.profitPct) / 100);
  const unitPrice = q ? roundUp(target / q, n(rules.unitRoundTo) || 1) : 0;
  const total = r2(unitPrice * q);
  const profit = r2(total - cost);
  const marginPct = total ? r2((profit / total) * 100) : 0;
  const market = n(item.marketPerUnit) * q;
  const vsMarketPct = market ? r2(((total - market) / market) * 100) : null;
  const warnings = [];
  if (q && n(item.minQty) && q < n(item.minQty)) warnings.push(`The smallest order for this is ${n(item.minQty)}.`);
  if (q && rules.minMarginPct != null && rules.minMarginPct !== "" && marginPct < Number(rules.minMarginPct))
    warnings.push(`Margin ${marginPct}% is below the ${Number(rules.minMarginPct)}% minimum.`);
  if (vsMarketPct !== null && vsMarketPct > 15)
    warnings.push(`This is ${vsMarketPct}% above the market price you set. Customers may find it dear.`);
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
    },
    cost: r2(cost),
    unitPrice,
    total,
    profit,
    marginPct,
    market: market ? r2(market) : null,
    vsMarketPct,
    optionLabels: chosen.map((o) => o.label),
    warnings,
  };
}

/** The line a priced job adds to a quote. */
export const quoteLine = (item, p) => ({
  description: [item.name, ...p.optionLabels].join(", "),
  qty: p.qty,
  unitPrice: p.unitPrice,
});
