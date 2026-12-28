// The working week in words (pure, testable). schedule: { 0..6 (Sunday..Saturday): [openMinute, closeMinute] | null }
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first

const at = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m % 1440 < 720 ? "AM" : "PM"}`;

/** [["Monday to Thursday", "9:00 AM to 5:00 PM"], ["Sunday", "Closed"]]: days in a row with the same hours share a line. */
export function hoursRows(schedule) {
  const out = [];
  for (const d of WEEK) {
    const w = schedule?.[d],
      text = w ? `${at(w[0])} to ${at(w[1])}` : "Closed",
      last = out.at(-1);
    if (last?.text === text) last.to = d;
    else out.push({ from: d, to: d, text });
  }
  return out.map((r) => [r.from === r.to ? DAYS[r.from] : `${DAYS[r.from]} to ${DAYS[r.to]}`, r.text]);
}
