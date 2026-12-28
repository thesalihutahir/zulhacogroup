// Closing a month, one after another, only when it is over and the bank is fully matched. Pure.
const next = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
};
/** The month to close next: the one after the last closed one, or the first month with anything in the books. */
export function monthToClose({ lockedThrough = "", firstMonth = "", now }) {
  const m = lockedThrough ? next(lockedThrough) : firstMonth;
  return m && m <= now ? m : null;
}
const name = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
/** Why this month cannot be closed, or "" when it can. */
export function closeProblem({ month, lockedThrough, firstMonth, now, unmatched }) {
  if (month !== monthToClose({ lockedThrough, firstMonth, now })) return "Months are closed one after another.";
  if (month >= now) return `${name(month)} is not over yet. You can close it from 1 ${name(next(month))}.`;
  if (unmatched) return `${unmatched} bank ${unmatched === 1 ? "payment is" : "payments are"} still to match.`;
  return "";
}
/** The last closed months, newest first. */
export function closedMonths({ lockedThrough = "", firstMonth = "", limit = 3 }) {
  if (!lockedThrough) return [];
  const out = [];
  let m = firstMonth && firstMonth <= lockedThrough ? firstMonth : lockedThrough;
  while (m <= lockedThrough) {
    out.push(m);
    m = next(m);
  }
  return out.slice(-limit).reverse();
}
export { name as monthName, next as nextMonth };
