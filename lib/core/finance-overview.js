// The accounts that hold money, and small helpers for months.
export const CASH_ACCOUNTS = ["1000", "1010", "1020", "1050"];

/** Month strings "YYYY-MM" from `from` to `to`, inclusive. */
export function monthRange(from, to) {
  const out = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
export const shiftMonth = (month, by) => {
  const [y, m] = month.split("-").map(Number),
    d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};
