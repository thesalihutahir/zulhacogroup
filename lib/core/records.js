// Company money records: fixed assets, Murabaha schedules and bank statements. Pure functions; amounts in naira
// unless a name ends in "Kobo".

export const monthIndex = (m) => {
  const [y, mo] = String(m).slice(0, 7).split("-").map(Number);
  return y * 12 + (mo - 1);
};
export const addMonths = (m, n) => {
  const i = monthIndex(m) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};
const kobo = (n) => Math.round(Number(n || 0) * 100);

// ---- Fixed assets (straight line, from the month after purchase) ----
/** Depreciation per month, in kobo. Land and assets with no useful life are not depreciated. */
export function monthlyDepreciationKobo(a) {
  const base = kobo(a.cost) - kobo(a.residual),
    months = Math.round(Number(a.lifeYears || 0) * 12);
  return base > 0 && months > 0 ? Math.floor(base / months) : 0;
}
/** Depreciation that should have been charged by the end of `month`, in kobo. The last month takes the remainder,
 *  so the total never passes cost less residual value. */
export function depreciationDueKobo(a, month) {
  if (!a.boughtOn || a.disposedOn) return 0;
  const base = Math.max(0, kobo(a.cost) - kobo(a.residual)),
    months = Math.round(Number(a.lifeYears || 0) * 12),
    elapsed = monthIndex(month) - monthIndex(a.boughtOn);
  if (!months || elapsed <= 0) return 0;
  return elapsed >= months ? base : Math.min(base, monthlyDepreciationKobo(a) * elapsed);
}
/** What to charge this month: what is due by now, less what is already charged. */
export const depreciationChargeKobo = (a, month) =>
  Math.max(0, depreciationDueKobo(a, month) - Number(a.depreciatedKobo || 0));
export const bookValueKobo = (a) => kobo(a.cost) - Number(a.depreciatedKobo || 0);

// ---- Murabaha and loans ----
/** Instalment schedule. cost: what the bank paid; profit: its agreed markup; count: number of monthly instalments;
 *  firstDue: YYYY-MM-DD. Each instalment carries an equal share of the profit (the last takes any remainder). */
export function murabahaSchedule({ cost, profit = 0, count, firstDue }) {
  const n = Math.max(1, Math.round(Number(count) || 1)),
    totalK = kobo(cost) + kobo(profit),
    profitK = kobo(profit),
    each = Math.floor(totalK / n),
    pEach = Math.floor(profitK / n),
    day = String(firstDue).slice(8, 10) || "01";
  const out = [];
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    const month = addMonths(String(firstDue).slice(0, 7), i);
    out.push({
      n: i + 1,
      month,
      due: `${month}-${day}`,
      amountKobo: last ? totalK - each * (n - 1) : each,
      profitKobo: last ? profitK - pEach * (n - 1) : pEach,
    });
  }
  return out;
}
/** Profit that should have become a cost by the end of `month` (one share per instalment month reached). */
export const profitDueKobo = (schedule, month) =>
  schedule.filter((s) => monthIndex(s.month) <= monthIndex(month)).reduce((t, s) => t + s.profitKobo, 0);
/** Where a loan stands: paid so far, what is left, the next instalment and how many are late. */
export function loanPosition(loan, today) {
  const sched = loan.schedule || [],
    total = sched.reduce((t, s) => t + s.amountKobo, 0),
    paid = (loan.payments || []).reduce((t, p) => t + kobo(p.amount), 0);
  let covered = paid;
  let next = null,
    late = 0;
  for (const s of sched) {
    if (covered >= s.amountKobo) {
      covered -= s.amountKobo;
      continue;
    }
    if (!next) next = { ...s, owingKobo: s.amountKobo - covered };
    if (s.due < today) late++;
    covered = 0;
  }
  return { totalKobo: total, paidKobo: paid, leftKobo: Math.max(0, total - paid), next, late };
}

// ---- Bank statements ----
/** Split CSV text into rows. Handles quotes, commas inside quotes and Windows line ends. */
export function parseCsv(text) {
  const rows = [];
  let row = [],
    cell = "",
    q = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");
/** Read a statement date as YYYY-MM-DD. Nigerian banks write the day first (01/12/2026 is 1 December). */
export function parseDate(v) {
  const t = String(v || "").trim();
  let m;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)))
    return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if ((m = t.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s-,]+(\d{2,4})/)) && MON[m[2].toLowerCase()])
    return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${pad(MON[m[2].toLowerCase()])}-${pad(m[1])}`;
  if ((m = t.match(/^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})/)) && MON[m[1].toLowerCase()])
    return `${m[3]}-${pad(MON[m[1].toLowerCase()])}-${pad(m[2])}`;
  return null;
}
/** "₦1,250.50", "(500.00)", "-500", "1,000.00 CR" as a number, or null when empty. */
export function parseAmount(v) {
  let t = String(v ?? "").trim();
  if (!t || t === "-") return null;
  const neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /\bDR\b/i.test(t);
  t = t.replace(/[^\d.]/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}
const HINTS = {
  date: [/^(txn|trans(action)?|posting|value)?\s*date/i, /date/i],
  description: [/narration|description|details|remarks|particulars|memo/i],
  money_in: [/^(credit|cr|money in|inflow|deposit|lodgement)s?(\s*amount)?$/i, /credit|money in|inflow|deposit/i],
  money_out: [/^(debit|dr|money out|outflow|withdrawal)s?(\s*amount)?$/i, /debit|money out|outflow|withdrawal/i],
  amount: [/^amount$/i, /amount/i],
  balance: [/balance/i],
  reference: [/ref|reference|session|transaction id/i],
};
/** Find the header row and guess which column is which. */
export function detectColumns(rows) {
  const hi = rows.slice(0, 15).findIndex((r) => r.some((c) => /date/i.test(c)) && r.length >= 3);
  const header = hi >= 0 ? rows[hi].map((c) => c.trim()) : [];
  const map = {};
  for (const [key, res] of Object.entries(HINTS))
    for (const re of res) {
      const i = header.findIndex((h, idx) => re.test(h) && !Object.values(map).includes(idx));
      if (i >= 0) {
        map[key] = i;
        break;
      }
    }
  return { headerRow: hi, header, map };
}
/** Turn the rows below the header into statement lines { date, description, amount (+in / -out), balance, reference }. */
export function statementLines(rows, headerRow, map) {
  const out = [];
  for (const r of rows.slice(headerRow + 1)) {
    const date = parseDate(r[map.date]);
    if (!date) continue;
    let amount = null;
    if (map.money_in != null || map.money_out != null) {
      const i = parseAmount(r[map.money_in]),
        o = parseAmount(r[map.money_out]);
      amount = (i ? Math.abs(i) : 0) - (o ? Math.abs(o) : 0);
    } else if (map.amount != null) amount = parseAmount(r[map.amount]);
    if (!amount) continue;
    out.push({
      date,
      description: String(r[map.description] ?? "")
        .trim()
        .slice(0, 300),
      amount: Math.round(amount * 100) / 100,
      balance: map.balance != null ? parseAmount(r[map.balance]) : null,
      reference: String(r[map.reference] ?? "")
        .trim()
        .slice(0, 100),
    });
  }
  return out;
}
/** A stable id for a statement line, so importing the same statement twice adds nothing. */
export function lineKey(l, account = "1010") {
  const s = `${account}|${l.date}|${l.amount}|${l.balance ?? ""}|${l.reference || l.description}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${account}-${l.date}-${h.toString(36)}`;
}
const dayDiff = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
/**
 * Pair statement lines with ledger entries on the same account: same amount (in kobo) and dated within `days` days.
 * statement: [{ id, date, amount }]; ledger: [{ id, date (YYYY-MM-DD), amountKobo (+in / -out) }].
 * Returns { pairs: [[statementId, ledgerId]], onlyBank: [ids], onlyBooks: [ids] }. Each entry is used once.
 */
export function autoMatch(statement, ledger, days = 3) {
  const used = new Set(),
    pairs = [];
  const sorted = [...statement].sort((a, b) => a.date.localeCompare(b.date));
  for (const s of sorted) {
    const k = kobo(s.amount);
    let best = null;
    for (const e of ledger) {
      if (used.has(e.id) || e.amountKobo !== k) continue;
      const d = dayDiff(s.date, e.date);
      if (d <= days && (!best || d < best.d)) best = { e, d };
    }
    if (best) {
      used.add(best.e.id);
      pairs.push([s.id, best.e.id]);
    }
  }
  const matchedS = new Set(pairs.map((p) => p[0]));
  return {
    pairs,
    onlyBank: statement.filter((s) => !matchedS.has(s.id)).map((s) => s.id),
    onlyBooks: ledger.filter((e) => !used.has(e.id)).map((e) => e.id),
  };
}
