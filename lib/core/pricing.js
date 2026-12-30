/** The price list. Pure functions, used by the Prices page, the new job screen, the quote editor, the request form's
 *  guide price and the server. A director types the selling price; nothing is worked out from costs (approved 29 Dec
 *  2026). All amounts are in naira.
 *
 *  An item: { name, division, sold: "number" | "size", cost, prices: [{ from, each }], options: [{ label, price }], online }
 *  - prices: what one costs the customer from a quantity up. By size, `from` and `each` count square feet.
 *  - cost: what one (or one square foot) costs us, or null. Only used to suggest a price and to know the lowest price.
 *  - group: the website page it shows on (a service's slug), images: up to four sample pictures. Both only for the website.
 *  - options: extras, priced for each piece. online: customers can pick it on the request form. */

/** The price rules (lib/core/pricing-form.js RULES shows them). Editable at Prices > Price rules. */
export const DEFAULT_PRICING_RULES = Object.freeze({
  suggestPct: 43, // suggested price = our cost + this
  floorPct: 25, // lowest price = our cost + this. Below it needs both directors and a reason.
  urgentPct: 20, // jobs needed in under 48 hours
  designMin: 5000, // design is its own line, never less than this
  depositPct: 70, // paid before work starts
  fullUpfrontUnder: 50000, // jobs below this are paid in full first
  quoteValidDays: 7,
});

const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? x : 0;
};
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const has = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

/** Saved rules over the defaults. Before 29 Dec 2026 overheads and profit were two rules: together they are suggestPct. */
export function pricingRules(saved) {
  const s = saved || {},
    out = { ...DEFAULT_PRICING_RULES };
  if (has(s.overheadPct) || has(s.profitPct)) {
    const o = has(s.overheadPct) ? n(s.overheadPct) : 10,
      p = has(s.profitPct) ? n(s.profitPct) : 30;
    out.suggestPct = r2(((1 + o / 100) * (1 + p / 100) - 1) * 100);
  }
  for (const k of Object.keys(out)) if (has(s[k])) out[k] = Number(s[k]);
  return out;
}

/** Round up to the next step. Never rounds down. */
export const roundUp = (x, step = 1) => r2(Math.ceil(r2(x) / step - 1e-9) * step);

/** A price to suggest for something that costs us `cost`: a round figure, never below cost + suggestPct. */
export function suggestedPrice(cost, saved) {
  const x = n(cost) * (1 + n(pricingRules(saved).suggestPct) / 100);
  return x ? roundUp(x, x < 50 ? 1 : x < 1000 ? 5 : x < 10000 ? 50 : 100) : 0;
}

/** How much the customer pays before work starts: everything under fullUpfrontUnder, otherwise depositPct. */
export function depositDue(total, rules = DEFAULT_PRICING_RULES) {
  const t = n(total);
  if (!t) return 0;
  if (n(rules.fullUpfrontUnder) && t < n(rules.fullUpfrontUnder)) return t;
  return Math.min(t, roundUp((t * n(rules.depositPct)) / 100, 1));
}

/** What the old price list charged for one: costs, then overheads, then profit, rounded up. Only priceItem uses it. */
function oldPrice(it, q, s) {
  const pct = (own, rule, usual) => (n(own) ? n(own) : has(rule) ? n(rule) : usual) / 100;
  const direct = (n(it.materialPerUnit) + n(it.labourPerUnit)) * q + n(it.setupCost);
  const target = direct * (1 + pct(it.overheadPct, s.overheadPct, 10)) * (1 + pct(it.profitPct, s.profitPct, 30));
  const step = has(s.roundTotalTo) ? n(s.roundTotalTo) : 500;
  if (step) return Math.ceil(roundUp(target, step) / q - 1e-9);
  const unit = target / q,
    tiers = Array.isArray(s.unitTiers) && s.unitTiers.length ? s.unitTiers : OLD_TIERS;
  return roundUp(unit, n(tiers.find((t) => !has(t.under) || unit < t.under)?.step) || 1);
}
const OLD_TIERS = [{ under: 1000, step: 10 }, { under: 10000, step: 50 }, { step: 100 }];

/** An item as it is now. One saved before 29 Dec 2026 held costs and percentages: it is read with the price those gave,
 *  and is stored the new way the next time somebody saves it. */
export function priceItem(it, saved) {
  if (Array.isArray(it?.prices)) return it;
  const { id, name, division } = it || {},
    s = saved || {},
    from = Math.max(1, Math.round(n(it?.minQty))),
    sample = Math.max(from, 100);
  // A setup cost made small orders dearer, so those keep a price for each size of order.
  const prices = [];
  for (const q of n(it?.setupCost) ? [from, 10, 50, 100, 500, 1000] : [from]) {
    const each = oldPrice(it || {}, n(it?.setupCost) ? q : sample, s),
      last = prices.at(-1);
    if (each && (!last || (q > last.from && each < last.each))) prices.push({ from: q, each });
  }
  const cost = r2(n(it?.materialPerUnit) + n(it?.labourPerUnit) + n(it?.setupCost) / sample);
  return {
    id,
    name,
    division,
    sold: "number",
    cost: cost || null,
    prices,
    options: (it?.options || []).map((o) => ({ label: o.label, price: suggestedPrice(o.costPerUnit, s) })),
    online: it?.active !== false,
  };
}

/** The item for people who may not see what things cost us: the lowest price instead of the cost. */
export function withoutCost(item, saved) {
  const { cost, ...it } = item;
  return { ...it, lowest: lowestEach(item, pricingRules(saved)) };
}
/** The lowest price of one (or one square foot), or null when nobody has said what it costs us. */
const lowestEach = (it, rules) =>
  n(it.cost) ? roundUp(n(it.cost) * (1 + n(rules.floorPct) / 100), 0.01) : n(it.lowest) || null;

/** The smallest order, in pieces or square feet. */
export const smallest = (item) => n(item?.prices?.[0]?.from) || 1;

/**
 * price(item, qty, { options, rules, urgent, design, size })
 * options: indexes of item.options chosen. urgent: under 48 hours. design: design fee asked (0 = no design).
 * size: { w, h } in feet, for an item sold by size. rules: saved settings (merged over the defaults).
 */
export function price(raw, qty, { options = [], rules: saved = {}, urgent = false, design = 0, size = null } = {}) {
  const rules = pricingRules(saved),
    item = priceItem(raw, saved);
  const q = Math.max(0, Math.floor(Number(qty) || 0)),
    bySize = item.sold === "size",
    w = n(size?.w),
    h = n(size?.h),
    area = bySize ? r2(w * h) : 1, // of one piece
    amount = r2(q * area);
  const row = [...item.prices].reverse().find((p) => amount >= p.from) || item.prices[0],
    each = n(row?.each);
  const chosen = area && each ? options.map((i) => item.options?.[i]).filter(Boolean) : [];
  const extras = r2(chosen.reduce((t, o) => t + n(o.price), 0));
  const one = area && each ? r2(each * area) + extras : 0;
  const unitPrice = q ? r2(one * (urgent ? 1 + n(rules.urgentPct) / 100 : 1)) : 0;
  const lowest = lowestEach(item, rules);
  const designFee = n(design) ? Math.max(n(design), n(rules.designMin)) : 0;
  const total = r2(unitPrice * q);
  return {
    qty: q,
    size: bySize ? { w, h } : null,
    area: amount,
    each,
    unitPrice,
    total,
    floorUnit: unitPrice && lowest ? roundUp(lowest * area + extras, 0.01) : null,
    designFee,
    jobTotal: r2(total + designFee),
    deposit: depositDue(total + designFee, rules),
    urgent: !!urgent,
    urgentPct: n(rules.urgentPct),
    chosen,
    tooSmall: amount > 0 && amount < smallest(item) ? smallest(item) : null,
  };
}

const feet = (v) => String(r2(v));
/** "6 × 4 ft" */
export const sizeText = (s) => (n(s?.w) && n(s?.h) ? `${feet(s.w)} × ${feet(s.h)} ft` : "");

/** The lines a priced job adds to a quote. Each carries its list and lowest price so the server can check price cuts. */
export const quoteLines = (item, p) => {
  const lines = [
    {
      description: [
        item.name,
        sizeText(p.size),
        ...p.chosen.map((o) => o.label),
        p.urgent ? "urgent (under 48 hours)" : "",
      ]
        .filter(Boolean)
        .join(", "),
      qty: p.qty,
      unitPrice: p.unitPrice,
      listUnitPrice: p.unitPrice,
      floorUnitPrice: p.floorUnit,
      ...(p.size ? { size: p.size } : {}),
    },
  ];
  if (p.designFee)
    lines.push({
      description: "Design",
      qty: 1,
      unitPrice: p.designFee,
      listUnitPrice: p.designFee,
      floorUnitPrice: p.designFee,
    });
  return lines;
};

/**
 * Who must agree to a quote line priced below its list price.
 * none: at or above list. director: below list, at or above the lowest price (either director).
 * both: below the lowest price (both directors and a written reason).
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
