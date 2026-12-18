/** Working days between two ISO dates (inclusive), using the company schedule (days with opening hours count). */
export function leaveDays(startISO, endISO, schedule) {
  if (!startISO || !endISO || endISO < startISO) return 0;
  let n = 0,
    d = new Date(`${startISO}T12:00:00Z`);
  const end = new Date(`${endISO}T12:00:00Z`);
  for (let i = 0; d <= end && i < 400; i++, d = new Date(d.getTime() + 86400000)) if (schedule?.[d.getUTCDay()]) n++;
  return n;
}
export const overlaps = (a, b) => a.start <= b.end && b.start <= a.end;
export const yearOf = (iso) => Number(String(iso).slice(0, 4));
/** Days left for a leave type this year: allowance minus approved days. null = no balance tracked. */
export function balance(type, leaves, year) {
  if (type.daysPerYear === null || type.daysPerYear === undefined) return null;
  const used = leaves
    .filter((l) => l.type === type.id && l.status === "approved" && yearOf(l.start) === year)
    .reduce((s, l) => s + l.days, 0);
  return Math.max(0, type.daysPerYear - used);
}
