// The two-screen request form (approved 27 Dec 2026): what it offers and what it saves. Pure.
import { FORM_FIELDS } from "../forms.js";
import { price, priceItem, quoteLines, smallest } from "./pricing.js";

export const OTHER = "other";

/** The first question of a division's form ("What do you need printed?"): where the item is saved. */
export const itemKey = (division) => FORM_FIELDS[division]?.[0]?.key || "item";
/** Divisions that sell by number ask "How many?". */
export const asksQuantity = (division) => (FORM_FIELDS[division] || []).some((f) => f.key === "quantity");

/** An item's extras as a customer sees them: what each is called and adds to one piece. */
const extrasOf = (item) =>
  (item.options || [])
    .filter((o, i, all) => o.label && all.findIndex((x) => x.label === o.label) === i)
    .map((o) => ({ label: o.label, price: Number(o.price) || 0 }));
/** Which of an item's extras these names are. By name, so a price list changed since cannot turn one into another. */
export const extrasPicked = (item, names) =>
  [...new Set((Array.isArray(names) ? names : []).map((n) => (item?.options || []).findIndex((o) => o.label === n)))]
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);
/** Needed in under 48 hours, counted to 6 PM in Lagos on the day: the same urgent price the counter gives. */
export const isUrgent = (due, at) =>
  /^\d{4}-\d{2}-\d{2}$/.test(due || "") && Date.parse(`${due}T17:00:00Z`) - at < 48 * 3600e3;

/** What a customer can pick for a division: its price list (names and extras, never costs), or a short usual list while
 *  the price list is empty. */
export function choicesFor(division, priceItems = []) {
  const own = priceItems
    .map((p) => priceItem(p))
    .filter((p) => p.division === division && p.online && p.name)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((p) => ({
      id: p.id,
      name: p.name,
      minQty: p.sold !== "size" && smallest(p) > 1 ? smallest(p) : null,
      ...(p.sold === "size" ? { size: true } : {}),
      ...(extrasOf(p).length ? { extras: extrasOf(p) } : {}),
      priced: true,
    }));
  if (own.length) return own;
  return (FORM_FIELDS[division]?.[0]?.options || [])
    .filter((o) => o !== "Other")
    .map((name) => ({ id: `n:${name}`, name, minQty: null, priced: false }));
}

/** What the customer picked on the form, as the first line of the price staff give them, extras and urgent included:
 *  the same sum as the guide price they saw. null when it is not on the price list. */
export function askedLine(r, priceList = [], rules = {}) {
  const item = r?.priceItemId ? priceList.find((x) => x.id === r.priceItemId) : null;
  if (!item) return null;
  const qty = Math.floor(Number(r.answers?.quantity) || 0) || (item.sold === "size" ? 1 : smallest(item)),
    options = extrasPicked(item, r.extras),
    urgent = isUrgent(r.deadline, r.createdMs || Date.now()),
    size = item.sold === "size" && r.size ? r.size : null;
  const [line] = quoteLines(item, price(item, qty, { options, urgent, size, rules }));
  return { ...line, priceItemId: item.id, options, urgent, size };
}

/** "200 wedding cards": the job's name on every screen until it is priced. */
export function requestSummary(item, qty) {
  const name = String(item || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 120);
  const n = Math.floor(Number(qty) || 0);
  if (!name) return "";
  if (n < 1) return name;
  if (n === 1) return name;
  // Price lists name one thing ("Wedding card with envelope"), so several of them take an s on the thing itself.
  const [, head, tail] = name.match(/^(.*?)((?:,| with | by | for | of | in | on | - | \(|\s\d).*)?$/i);
  const many = /[a-z]$/i.test(head) && !/(s|ing|x|ch|sh)$/i.test(head) ? `${head}s${tail || ""}` : name;
  // Only an ordinary capital is lowered: "Business cards" but not "A5 flyers" or "NCR books".
  const soft = /^[A-Z][a-z]/.test(many) ? many[0].toLowerCase() + many.slice(1) : many;
  return `${n.toLocaleString("en-NG")} ${soft}`;
}
