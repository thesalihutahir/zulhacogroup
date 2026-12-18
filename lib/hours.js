// Business-hours maths in West Africa Time (UTC+1, no daylight saving).
// Schedule: { 0..6 (Sun..Sat): [openMinute, closeMinute] | null }
const WAT = 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_SCHEDULE = {
  0: null,
  1: [540, 1020],
  2: [540, 1020],
  3: [540, 1020],
  4: [540, 1020],
  5: [540, 750],
  6: [540, 1020],
};

export function businessMinutesBetween(startMs, endMs, schedule = DEFAULT_SCHEDULE) {
  if (!(endMs > startMs)) return 0;
  let total = 0;
  let dayStart = Math.floor((startMs + WAT) / DAY) * DAY - WAT; // midnight WAT as UTC ms
  for (let i = 0; i < 40 && dayStart < endMs; i++, dayStart += DAY) {
    const win = schedule[new Date(dayStart + WAT).getUTCDay()];
    if (!win) continue;
    const s = Math.max(dayStart + win[0] * 60000, startMs);
    const e = Math.min(dayStart + win[1] * 60000, endMs);
    if (e > s) total += (e - s) / 60000;
  }
  return total;
}
export function isOpenNow(schedule = DEFAULT_SCHEDULE, nowMs = Date.now()) {
  const d = new Date(nowMs + WAT);
  const win = schedule[d.getUTCDay()];
  if (!win) return false;
  const m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return m >= win[0] && m < win[1];
}
