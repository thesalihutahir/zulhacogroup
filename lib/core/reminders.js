export const DAY = 86400000;
export const daysUntil = (iso, today) =>
  Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY);
export const FILING_STEPS = [30, 14, 7, 1, 0];
export const DOC_STEPS = [60, 30, 14, 7, 0];
/** Which reminder (if any) is due now: the smallest step we have reached and not yet sent. Overdue items repeat weekly. */
export function dueStep(days, steps, sent = [], lastOverdueMs = 0, nowMs = Date.now()) {
  if (days < 0) return nowMs - lastOverdueMs >= 7 * DAY ? "overdue" : null;
  const reached = steps.filter((s) => days <= s && !sent.includes(s));
  return reached.length ? Math.min(...reached) : null;
}
export function nextDue(iso, recurring) {
  if (!recurring || recurring === "none") return null;
  const [y, m, d] = iso.split("-").map(Number),
    add = { monthly: 1, quarterly: 3, annual: 12 }[recurring];
  const total = m - 1 + add,
    ty = y + Math.floor(total / 12),
    tm = total % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate(); // keep to the end of a shorter month
  return `${ty}-${String(tm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
export const filingState = (f, today) =>
  f.status === "filed"
    ? "filed"
    : daysUntil(f.dueDate, today) < 0
      ? "overdue"
      : daysUntil(f.dueDate, today) <= 30
        ? "soon"
        : "upcoming";
