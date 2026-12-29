// The two-screen request form (approved 27 Dec 2026): what it offers and what it saves. Pure.
import { FORM_FIELDS } from "../forms.js";
import { priceItem, smallest } from "./pricing.js";

export const OTHER = "other";

/** The first question of a division's form ("What do you need printed?"): where the item is saved. */
export const itemKey = (division) => FORM_FIELDS[division]?.[0]?.key || "item";
/** Divisions that sell by number ask "How many?". */
export const asksQuantity = (division) => (FORM_FIELDS[division] || []).some((f) => f.key === "quantity");

/** What a customer can pick for a division: its price list (names only, never costs), or a short usual list while the
 *  price list is empty. */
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
      priced: true,
    }));
  if (own.length) return own;
  return (FORM_FIELDS[division]?.[0]?.options || [])
    .filter((o) => o !== "Other")
    .map((name) => ({ id: `n:${name}`, name, minQty: null, priced: false }));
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
