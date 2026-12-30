// What the Prices and Price rules pages show, and their forms. Shared by the website (components/admin/pricing) and the
// app routes (/api/app/pricing, /api/app/price) so both show the same thing.
import { pricingRules, priceItem, sizeText, smallest } from "./pricing.js";
import { grouped, moneyValue, naira } from "../format.js";

/** The price rules, in the order shown. kind: plus (a percentage added), pct, money or days. `example`: a sum worked out
 *  while typing, where {x} is `base` plus the percentage (or the percentage of it). */
export const RULES = [
  [
    "Our prices",
    [
      {
        key: "suggestPct",
        title: "Suggested price",
        sub: "Added to our cost",
        kind: "plus",
        max: 1000,
        help: "Our cost, plus this much for rent, power and profit.",
        example: { text: "Something that costs us ₦1,000 is suggested at {x}.", base: 1000, plus: true },
      },
      {
        key: "floorPct",
        title: "Lowest price",
        sub: "Added to our cost. Below it, both directors must agree",
        kind: "plus",
        max: 500,
        help: "One director can lower a price down to this. Below it, both must agree and say why.",
        example: { text: "For something that costs us ₦1,000, the lowest is {x}.", base: 1000, plus: true },
      },
    ],
  ],
  [
    "Added to a job",
    [
      {
        key: "urgentPct",
        title: "Urgent, under 48 hours",
        sub: "Added to the price",
        kind: "plus",
        max: 500,
        help: "For jobs needed in under 48 hours.",
        example: { text: "A ₦10,000 job becomes {x}.", base: 10000, plus: true },
      },
      {
        key: "designMin",
        title: "Design, at least",
        sub: "When we make the design",
        kind: "money",
        max: 1e8,
        help: "The least we charge when we make the design.",
      },
    ],
  ],
  [
    "Paying",
    [
      {
        key: "depositPct",
        title: "Deposit before work starts",
        sub: "The rest when it is ready",
        kind: "pct",
        max: 100,
        help: "How much of the price the customer pays first.",
        example: { text: "On a ₦100,000 job, {x} comes first.", base: 100000 },
      },
      {
        key: "fullUpfrontUnder",
        title: "Pay in full, jobs under",
        sub: "No deposit for small jobs",
        kind: "money",
        max: 1e10,
        help: "Jobs below this are paid in full before work starts.",
      },
      {
        key: "quoteValidDays",
        title: "A quote is good for",
        sub: "Then we price it again",
        kind: "days",
        min: 1,
        max: 90,
        help: "How many days the customer has to accept the price.",
      },
    ],
  ],
];
const SHOWN = {
  plus: (v) => `+${v}%`,
  pct: (v) => `${v}%`,
  money: naira,
  days: (v) => (v === 1 ? "1 day" : `${v} days`),
};

/** The rules with their values, ready to show: [{ title, rows: [{ ...rule, value, shown }] }]. */
export function ruleGroups(saved) {
  const r = pricingRules(saved);
  return RULES.map(([title, rows]) => ({
    title,
    rows: rows.map((x) => ({ ...x, value: r[x.key], shown: SHOWN[x.kind](r[x.key]) })),
  }));
}
/** The sum under a rule while it is being changed. */
export const ruleExample = ({ example: e }, value) =>
  e ? e.text.replace("{x}", naira(e.base * ((e.plus ? 1 : 0) + moneyValue(value) / 100))) : "";

export const blankItem = (division) => ({
  name: "",
  division,
  sold: "number",
  cost: "",
  prices: [{ from: "1", each: "" }],
  options: [],
  online: true,
  group: "",
  images: [],
});

/** Sample pictures of one item, the first one on its card. */
export const MAX_PICTURES = 4;

/** What somebody typed (text, with or without commas) to a stored item. Empty rows are left out. */
export const asItem = (f) => ({
  name: String(f.name || "").trim(),
  division: f.division,
  sold: f.sold === "size" ? "size" : "number",
  cost: moneyValue(f.cost) > 0 ? moneyValue(f.cost) : null,
  prices: (f.prices || [])
    .map((p) => ({ from: Math.max(1, Math.round(moneyValue(p.from))), each: moneyValue(p.each) }))
    .filter((p) => p.each > 0)
    .sort((a, b) => a.from - b.from),
  options: (f.options || [])
    .map((o) => ({ label: String(o.label || "").trim(), price: moneyValue(o.price) }))
    .filter((o) => o.label),
  online: f.online !== false,
  group: String(f.group || ""),
  images: (Array.isArray(f.images) ? f.images : []).filter((u) => typeof u === "string" && u).slice(0, MAX_PICTURES),
});
/** Why an item cannot be saved yet, in plain words, or null. `groups`: the website pages of its division. What customers
 *  can order needs one of them, or it would show nowhere. */
export function itemProblem(it, groups = []) {
  if (it.name.length < 2) return "Give it a name.";
  if (!it.prices.length) return "Give it a price.";
  if (new Set(it.prices.map((p) => p.from)).size < it.prices.length)
    return "Two prices start from the same quantity. Change one of them.";
  if (it.online && groups.length && !groups.some((g) => g.slug === it.group))
    return "Choose where customers find it on the website.";
  return null;
}

/** "You make ₦60 on each", for a price beside what it costs us. null when either is missing. */
export function gain(each, cost, sold) {
  const p = moneyValue(each),
    c = moneyValue(cost);
  if (!(p > 0) || !(c > 0)) return null;
  const x = Math.round((p - c) * 100) / 100,
    on = sold === "size" ? "on each sq ft" : "on each";
  return x > 0
    ? { ok: true, text: `You make ${naira(x)} ${on}` }
    : { ok: false, text: x < 0 ? `You lose ${naira(-x)} ${on}` : `You make nothing ${on}` };
}

/** An item's row in the list. `own`: for people who set prices, who also see what is not online. */
export function itemRow(it, own = true) {
  const from = smallest(it);
  return {
    sub:
      (it.sold === "size"
        ? from > 1
          ? `By size, from ${grouped(from)} sq ft`
          : "By size"
        : from > 1
          ? `From ${grouped(from)}`
          : "Any number") + (own && it.online === false ? ", not online" : ""),
    value: naira(it.prices?.[0]?.each),
    unit: it.sold === "size" ? "a sq ft" : "",
  };
}

/** A worked-out price (lib/core/pricing.js `price`) in words: the sums, then what the customer pays. */
export function priceView(p) {
  const rows = [],
    q = grouped(p.qty);
  if (p.size) {
    rows.push({ label: `${q} of ${sizeText(p.size)}`, value: `${grouped(p.area)} sq ft` });
    rows.push({ label: "Price", value: `${naira(p.each)} a sq ft` });
  } else rows.push({ label: `${q} at ${naira(p.each)}`, value: naira(p.each * p.qty) });
  for (const o of p.chosen)
    rows.push({ label: `${o.label}, ${q} at ${naira(o.price)}`, value: naira(o.price * p.qty) });
  if (p.urgent) {
    const before = p.unitPrice / (1 + p.urgentPct / 100);
    rows.push({ label: `Urgent, +${p.urgentPct}%`, value: naira((p.unitPrice - before) * p.qty) });
  }
  if (p.designFee) rows.push({ label: "Design", value: naira(p.designFee) });
  return {
    rows,
    total: naira(p.jobTotal),
    warning: p.tooSmall ? `The smallest order is ${grouped(p.tooSmall)}${p.size ? " sq ft" : ""}.` : null,
  };
}

/** The Prices page's items: today's shape, by name. */
export const readItems = (docs, saved) =>
  docs.map((d) => priceItem(d, saved)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
