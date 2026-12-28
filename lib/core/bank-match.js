// Matching a bank statement with our books (approved 27 Dec 2026). Pure: amounts in kobo, dates as YYYY-MM-DD.
import { toMinor } from "./ledger.js";

const gap = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const DULL = new Set([
  "transfer",
  "from",
  "bank",
  "payment",
  "zulhaco",
  "horizon",
  "prints",
  "limited",
  "paid",
  "with",
]);
const words = (s) =>
  new Set(
    String(s || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !DULL.has(w))
  );
export const alike = (a, b) => {
  const x = words(a);
  return [...words(b)].some((w) => x.has(w));
};
/** Entries that could be this statement line: exactly the same amount, not refused before, likeliest first. */
export function candidates(line, entries) {
  const k = toMinor(line.amount);
  return entries
    .filter((e) => e.amountKobo === k && !(line.not || []).includes(e.id))
    .map((e) => ({
      e,
      days: gap(line.date, e.date),
      same: alike(line.description, `${e.name || ""} ${e.memo} ${e.ref || ""}`),
    }))
    .filter((x) => x.days <= 31)
    .sort((a, b) => b.same - a.same || a.days - b.days)
    .map((x) => x.e);
}
/** Pairs nobody needs to look at: within 3 days, the only entry of that amount, the only line of it, and the same name. */
export function surePairs(lines, entries) {
  const near = (l, e) =>
    e.amountKobo === toMinor(l.amount) && gap(l.date, e.date) <= 3 && !(l.not || []).includes(e.id);
  const out = [];
  for (const l of lines) {
    const mine = entries.filter((e) => near(l, e));
    if (mine.length !== 1 || lines.filter((x) => near(x, mine[0])).length !== 1) continue;
    if (alike(l.description, `${mine[0].name || ""} ${mine[0].memo} ${mine[0].ref || ""}`))
      out.push([l.id, mine[0].id]);
  }
  return out;
}

export const dayText = (d) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const CHARGE = /\b(charges?|fees?|vat|stamp duty|levy|sms|emtl|commission)\b/i;
/** What the page shows. lines: the bank's rows with `matched`; entries: our books' rows on the same account. */
export function matchView(lines, entries) {
  const used = new Set(lines.map((l) => l.matched).filter(Boolean)),
    free = entries.filter((e) => !used.has(e.id)),
    byId = Object.fromEntries(entries.map((e) => [e.id, e]));
  const entry = (e) => ({
    id: e.id,
    name: e.name || e.memo || "No description",
    sub: `${e.by ? `${e.amountKobo > 0 ? "Taken" : "Recorded"} by ${e.by}, ` : ""}${dayText(e.date)}`,
    amount: Math.abs(e.amountKobo) / 100,
    in: e.amountKobo > 0,
  });
  const left = lines
    .filter((l) => !l.matched)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((l) => {
      const found = candidates(l, free);
      return {
        id: l.id,
        day: dayText(l.date),
        text: l.description || "No description",
        amount: Math.abs(l.amount),
        in: l.amount > 0,
        charge: l.amount < 0 && CHARGE.test(l.description || ""),
        match: found[0] ? entry(found[0]) : null,
      };
    });
  // The likeliest ones first, so the card on top is always one a tap can finish.
  left.sort((a, b) => !!b.match - !!a.match);
  const done = lines.filter((l) => l.matched);
  // In our books, but the statement has already gone past that day without it.
  const last = lines.reduce((m, l) => (l.date > m ? l.date : m), ""),
    first = lines.reduce((m, l) => (!m || l.date < m ? l.date : m), "");
  return {
    left,
    matched: {
      n: done.length,
      total: done.reduce((s, l) => s + Math.abs(l.amount), 0),
      rows: done.map((l) => ({
        id: l.id,
        name: byId[l.matched]?.name || byId[l.matched]?.memo || l.description,
        sub: `${dayText(l.date)}, ${l.description}`,
        amount: Math.abs(l.amount),
        in: l.amount > 0,
      })),
    },
    missing: last ? free.filter((e) => e.date >= first && gap(e.date, last) > 3 && e.date < last).map(entry) : [],
  };
}
