// Income and expenses as people read them (approved 27 Dec 2026), from the ledger's monthly rows (kobo). Pure.
import { ACCOUNT, fromMinor } from "./ledger.js";
import { shiftMonth } from "./finance-overview.js";

// A cost that moves no money: machines losing value.
const NOT_SPENT = ["5300"];
export const SPENT_ON = [
  { id: "printing", name: "Printing materials and print shops", icon: "printer", accounts: ["5000", "5010", "5020"] },
  { id: "pay", name: "Pay", icon: "users", accounts: ["5040", "5100", "5110", "6010", "6020", "6030"] },
  { id: "rent", name: "Rent", icon: "building", accounts: ["5200", "6100"] },
  { id: "repairs", name: "Equipment and repairs", icon: "briefcase", accounts: ["5260", "5270", "6180", "6210"] },
  { id: "transport", name: "Transport and delivery", icon: "truck", accounts: ["5030", "5220", "6150"] },
  { id: "other", name: "Everything else", icon: "receipt", accounts: [] },
];
const groupOf = (code) => (SPENT_ON.find((g) => g.accounts.includes(code)) || SPENT_ON.at(-1)).id;

/**
 * What came in, what went out and what is left, in kobo. `divisions`: only these ones; null: everything.
 * Came in = what customers paid: work billed, less what they still owe, plus deposits. Went out = every cost recorded.
 */
export function incomeSummary(rows, { from, to, divisions = null }) {
  const spent = Object.fromEntries(SPENT_ON.map((g) => [g.id, 0]));
  let came = 0;
  for (const r of rows) {
    if (r.month < from || r.month > to || (divisions && !divisions.includes(r.division))) continue;
    const d = r.debit || 0,
      c = r.credit || 0,
      type = ACCOUNT[r.account]?.type;
    if (type === "income" || r.account === "1100" || r.account === "2100") came += c - d;
    else if (r.account === "2300") came += c;
    else if (type === "expense" && !NOT_SPENT.includes(r.account)) spent[groupOf(r.account)] += d - c;
  }
  const groups = SPENT_ON.map((g) => ({ id: g.id, name: g.name, icon: g.icon, amount: spent[g.id] })).filter(
    (g) => g.amount
  );
  const went = groups.reduce((s, g) => s + g.amount, 0);
  return { came, went, left: came - went, groups };
}

const name = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
/** The three chips: this month, the one before, and the year so far. */
export const incomePeriods = (now) => {
  const last = shiftMonth(now, -1),
    year = now.slice(0, 4);
  return [
    { id: "", label: name(now), from: now, to: now, title: `Left over in ${name(now)} so far` },
    { id: "last", label: name(last), from: last, to: last, title: `Left over in ${name(last)}` },
    { id: "year", label: "This year", from: `${year}-01`, to: now, title: `Left over in ${year} so far` },
  ];
};
/** Display-ready, for the website and the app. */
export function incomeView(rows, { now, period = "", divisions = null }) {
  const periods = incomePeriods(now),
    p = periods.find((x) => x.id === period) || periods[0],
    s = incomeSummary(rows, { ...p, divisions });
  return {
    period: p.id,
    periods: periods.map(({ id, label }) => ({ id, label })),
    title: p.title,
    left: fromMinor(s.left),
    came: fromMinor(s.came),
    went: fromMinor(s.went),
    groups: s.groups.map((g) => ({ ...g, amount: fromMinor(g.amount) })),
  };
}
