// Reading a bank statement PDF. The reader (pdf.js on the website, PDFium in the app) gives every piece of text with
// its place on the page; this puts the pieces back into a table, so the rest works as it does for a CSV file.
// A piece is [x, y, width, text], with y counted from the top of the page.
import { detectColumns, parseAmount, statementLines } from "./records.js";

const LINE = 3, // pieces this close in height are on the same line
  LEAD = 14.5; // the most between two lines of one heading
const cents = (n) => Math.round((n || 0) * 100);

/** The page as lines of text, top first. */
function linesOf(page) {
  const out = [];
  for (const p of [...page].sort((a, b) => a[1] - b[1])) {
    const last = out.at(-1);
    if (last && p[1] - last.y <= LINE) last.items.push(p);
    else out.push({ y: p[1], items: [p] });
  }
  for (const l of out) {
    l.items.sort((a, b) => a[0] - b[0]);
    l.text = l.items.map((i) => i[3]).join(" ");
  }
  return out;
}

const hasHeads = (t) =>
  /date/i.test(t) &&
  /(credit|deposit|lodg|money in|paid in|inflow)/i.test(t) &&
  /(debit|withdraw|money out|paid out|outflow)/i.test(t)
    ? true
    : /date/i.test(t) && /amount/i.test(t) && /balance/i.test(t);

/** The heading of the table on this page: its columns and where it ends. Null when the page has none. */
function headingOf(lines) {
  const plain = lines.map((l) => !/\d/.test(l.text));
  for (let i = 0; i < lines.length; i++)
    for (let n = 1; n <= 4 && i + n <= lines.length; n++) {
      if (!plain[i + n - 1] || (n > 1 && lines[i + n - 1].y - lines[i + n - 2].y > LEAD)) break;
      if (!hasHeads(lines.slice(i, i + n).map((l) => l.text).join(" "))) continue; // prettier-ignore
      let end = i + n;
      while (end < lines.length && plain[end] && lines[end].y - lines[end - 1].y <= LEAD) end++;
      const cols = [];
      const items = lines.slice(i, end).flatMap((l) => l.items);
      for (const [x, y, w, text] of items.sort((a, b) => a[0] - b[0])) {
        const c = cols.at(-1);
        if (c && x <= c.x1 + LINE) {
          c.x1 = Math.max(c.x1, x + w);
          c.parts.push([y, x, text]);
        } else cols.push({ x0: x, x1: x + w, parts: [[y, x, text]] });
      }
      for (const c of cols)
        c.name = c.parts
          .sort((a, b) => a[0] - b[0] || a[1] - b[1])
          .map((p) => p[2].trim())
          .join(" ");
      return { cols, bottom: lines[end - 1].y };
    }
  return null;
}

/** The column a piece belongs to: the one it lies under most, or the nearest. */
function columnOf([x, , w], cols) {
  let best = 0,
    score = -Infinity;
  cols.forEach((c, i) => {
    const under = Math.min(x + w, c.x1) - Math.max(x, c.x0);
    const s = under > 0 ? under + (Math.abs(x - c.x0) < 2 ? 1000 : 0) : under;
    if (s > score) [best, score] = [i, s];
  });
  return best;
}

const wide = (name) => /date|ref|session|\bid\b/i.test(name);
/** Cut words go back together: a long date or reference is broken anywhere, other text only between words. */
function cellText(parts, name) {
  let t = "";
  for (const [, , , s] of parts.sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    const tight = !t || (wide(name) && (/[-:/|_T]$/.test(t) || (!/date/i.test(name) && !/\s/.test(t))));
    t += (tight ? "" : " ") + s.trim();
  }
  return t;
}

/** Lines printed on nearly every page at the same place (page numbers, bank address) are not payments. */
function furniture(pages) {
  const seen = new Map(),
    key = (l) => `${Math.round(l.y / 4)}|${l.text.replace(/\d+/g, "#")}`;
  for (const p of pages) for (const k of new Set(p.map(key))) seen.set(k, (seen.get(k) || 0) + 1);
  return (l) =>
    /^page\s*\d+|\bpage\s+\d+\s*(of|\/)\s*\d+/i.test(l.text) ||
    (pages.length >= 3 && l.text.length >= 12 && seen.get(key(l)) >= pages.length * 0.8);
}

const FIGURE = /^[^a-z]*\d[\d,]*(\.\d+)?[^a-z]*(cr|dr)?$/i;

/** The whole statement as rows of cells, headings first (what parseCsv gives for a CSV), and its own totals. */
export function pdfRows(pages) {
  const sheets = pages.map((page) => linesOf(page.filter((p) => String(p[3]).trim()))),
    skip = furniture(sheets);
  let cols = null,
    names = null,
    base = 0;
  const tape = [], // every line under the headings, all pages as one long page, because a row can run over a page end
    text = [];
  for (const lines of sheets) {
    const head = headingOf(lines);
    if (!cols) text.push(...lines.map((l) => l.text));
    if (head && !cols) names = head.cols.map((c) => c.name);
    if (head && (!cols || head.cols.length === cols.length)) cols = head.cols;
    if (!cols) continue;
    const body = lines.filter((l) => (!head || l.y > head.bottom + LINE) && !skip(l));
    if (!body.length) continue;
    // The gap at a page end is unknown: wider than between two lines of one row, narrower than between two rows.
    const shift = tape.length ? base + 1.6 * LEAD - body[0].y : 0;
    for (const l of body) {
      const cells = l.items.map((p) => [columnOf(p, cols), [p[0], p[1] + shift, p[2], p[3]]]);
      tape.push({ y: l.y + shift, cells });
    }
    base = tape.at(-1).y;
  }
  const rows = names ? [names] : [];
  if (names) {
    const { map } = detectColumns([names]);
    // One figure that every payment has: its balance, or else what came in or went out.
    const mark = map.balance != null ? [map.balance] : [map.money_in, map.money_out, map.amount];
    const marks = tape.flatMap((l, i) =>
      l.cells.some(([c, p]) => mark.includes(c) && FIGURE.test(p[3].trim())) ? [i] : []
    );
    // Between two rows is the widest space, whether their words are lined up at the top or in the middle.
    const cuts = marks.slice(1).map((b, k) => {
      let at = b,
        gap = 0;
      for (let i = marks[k] + 1; i <= b; i++) {
        const g = tape[i].y - tape[i - 1].y;
        if (g >= gap - 0.5) [at, gap] = [i, Math.max(gap, g)];
      }
      return at;
    });
    const reach = Math.max(0, ...cuts.map((c, k) => tape[c - 1].y - tape[marks[k]].y)) || 3 * LEAD;
    marks.forEach((m, k) => {
      // Whatever follows the last payment at a distance (totals, small print) is not part of it.
      const own = tape
        .slice(k ? cuts[k - 1] : 0, cuts[k] ?? tape.length)
        .filter((l) => l.y - tape[m].y <= reach + LINE);
      const cells = names.map(() => []);
      for (const [c, p] of own.flatMap((l) => l.cells)) cells[c].push(p);
      rows.push(cells.map((c, i) => cellText(c, names[i])));
    });
  }
  const said = (re) => {
    const m = text.join("\n").match(re);
    return m ? Math.abs(parseAmount(m[1])) : null;
  };
  return {
    rows,
    totalIn: said(/total\s+(?:credits?|deposits?|lodge?ments?|money in)\D{0,12}([\d,]+\.\d\d)/i),
    totalOut: said(/total\s+(?:debits?|withdrawals?|money out)\D{0,12}([\d,]+\.\d\d)/i),
  };
}

/**
 * Do the figures hold together? Each balance must follow from the payment beside it, and the payments must add up to
 * the statement's own totals. This is what tells a well read statement from a badly read one, so a statement with
 * neither is not accepted.
 */
export function checkStatement(read, headerRow, map) {
  const rows = read.rows.slice(headerRow + 1),
    lines = statementLines(read.rows, headerRow, map);
  const header = read.rows[headerRow] || [],
    before = header.findIndex((h) => /balance.*before|opening/i.test(h));
  let wrong = 0,
    checked = 0;
  if (before >= 0 && map.balance !== before) {
    for (const r of rows) {
      const [l] = statementLines([header, r], 0, map);
      if (!l || l.balance == null) continue;
      checked++;
      if (cents(parseAmount(r[before])) + cents(l.amount) !== cents(l.balance)) wrong++;
    }
  } else {
    const has = lines.filter((l) => l.balance != null);
    const breaks = (list) =>
      list.slice(1).filter((l, i) => cents(list[i].balance) + cents(l.amount) !== cents(l.balance)).length;
    checked = Math.max(0, has.length - 1);
    wrong = Math.min(breaks(has), breaks([...has].reverse()));
  }
  const sum = (sign) => lines.reduce((t, l) => t + (Math.sign(l.amount) === sign ? cents(Math.abs(l.amount)) : 0), 0);
  const totals =
    (read.totalIn == null || cents(read.totalIn) === sum(1)) &&
    (read.totalOut == null || cents(read.totalOut) === sum(-1));
  const proof =
    checked > 0 || (read.totalIn != null && read.totalOut != null) || (lines.length === 1 && lines[0].balance != null);
  return { lines: lines.length, checked, wrong, totals, ok: lines.length > 0 && !wrong && totals && proof };
}

export const PDF_WORDS = {
  picture:
    "This PDF is only a picture of a statement, so its words cannot be read. Download it again from the bank's app.",
  table: "No list of payments was found in this PDF. Choose the account statement, or download it as CSV.",
  wrong: "The figures in this PDF do not add up, or have no balance to check them with, so nothing can be added.",
};

/** A read PDF as the statement desk needs it: the rows, which column is which, or what is wrong with it. */
export function openPdf(pages) {
  if (!pages.some((p) => p.length)) return { error: PDF_WORDS.picture };
  const read = pdfRows(pages),
    det = detectColumns(read.rows);
  if (det.headerRow < 0 || read.rows.length < 2) return { error: PDF_WORDS.table };
  return { read, rows: read.rows, ...det };
}
