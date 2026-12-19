import { naira } from "@/lib/format";

const DIVS = ["prints", "multimedia", "apparel", "aid"];
const worldOf = (d) => (DIVS.includes(d) ? d : "group");
const NAMES = {
  group: "Zulhaco Group",
  prints: "Zulhaco Prints",
  multimedia: "Zulhaco Multimedia",
  apparel: "Zulhaco Apparel",
  aid: "Zulhaco Aid",
};

/** The paper every document sits on: white, in the division's ink, and built from outlines rather than fills
 *  so it prints cleanly on a black-and-white printer. Everything outside it is hidden when printed. */
export function DocSheet({ division, title, number, subtitle, aside, children }) {
  const w = worldOf(division);
  return (
    <article data-doc={w} className="doc mx-auto w-full max-w-3xl">
      <header className="doc-head">
        <img src={`/brand/logo-${w}.svg`} alt={NAMES[w]} className="h-12 w-auto sm:h-14" />
        <div className="text-right">
          <p className="doc-title">{title}</p>
          {number && <p className="doc-number">{number}</p>}
          {subtitle && <p className="doc-sub">{subtitle}</p>}
          {aside}
        </div>
      </header>
      <div className="space-y-5">{children}</div>
    </article>
  );
}

/** An outlined card with a small label. */
export const DocCard = ({ label, className = "", children }) => (
  <section className={`doc-card ${className}`}>
    {label && <p className="doc-label">{label}</p>}
    {children}
  </section>
);

/** A simple ruled table: first column left, the rest right-aligned figures. */
export function DocTable({ columns, rows, empty = "None" }) {
  return (
    <table className="doc-table">
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={c} className={i > 0 ? "text-right" : ""}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length ? (
          rows.map((r, n) => (
            <tr key={n}>
              {r.map((c, i) => (
                <td key={i} className={i > 0 ? "num" : ""}>
                  {c}
                </td>
              ))}
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={columns.length}>{empty}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

/** Totals, with the last strong line set apart by a heavier rule. */
export const DocTotals = ({ totals }) => (
  <div className="doc-totals">
    {totals.map(([k, v, strong], i) => (
      <div key={i} className={strong ? "strong" : ""}>
        <span>{k}</span>
        <span className="num">{typeof v === "number" ? naira(v) : v}</span>
      </div>
    ))}
  </div>
);

/** A business document: invoice, quote, receipt or payslip. */
export default function DocumentLayout({
  division,
  title,
  number,
  meta = [],
  from,
  to,
  columns = ["Description", "Qty", "Unit price", "Amount"],
  rows = [],
  totals = [],
  notes,
  footer,
  footerLabel = "Payment details",
  children,
}) {
  return (
    <DocSheet division={division} title={title} number={number}>
      <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        <DocCard label="From">
          {from.map((l, i) => (
            <p key={i} className={i === 0 ? "font-semibold" : "doc-soft"}>
              {l}
            </p>
          ))}
        </DocCard>
        <DocCard label={to.label || "Billed to"}>
          {to.lines.map((l, i) => (
            <p key={i} className={i === 0 ? "font-semibold" : "doc-soft"}>
              {l}
            </p>
          ))}
        </DocCard>
      </div>
      {meta.length > 0 && (
        <dl className="doc-meta">
          {meta.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {rows.length > 0 && <DocTable columns={columns} rows={rows} />}
      {totals.length > 0 && <DocTotals totals={totals} />}
      {children}
      {notes && (
        <DocCard label="Notes">
          <p className="whitespace-pre-wrap">{notes}</p>
        </DocCard>
      )}
      {footer && (
        <DocCard label={footerLabel}>
          <p className="whitespace-pre-wrap doc-soft">{footer}</p>
        </DocCard>
      )}
    </DocSheet>
  );
}
