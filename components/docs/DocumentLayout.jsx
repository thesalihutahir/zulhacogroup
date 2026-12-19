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

/** Each kind of document has its own colour, icon and badge so it can be told apart at a glance, even from across a
 *  room: the colour band, the big title and (for receipts) a PAID stamp. Keys are matched from the title. */
export const DOC_TYPES = {
  quotation: { icon: "M4 4h16v16H4z M8 9h8 M8 13h8 M8 17h5", stamp: null },
  invoice: { icon: "M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6", stamp: null },
  receipt: { icon: "M5 12l4 4L19 6", stamp: "PAID" },
  payslip: { icon: "M3 7h18v10H3z M7 12h.01 M17 12h.01 M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4", stamp: null },
  statement: { icon: "M4 19V5 M4 19h16 M8 15l3-4 3 2 4-6", stamp: null },
  books: { icon: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11", stamp: null },
  report: { icon: "M6 3h9l4 4v14H6z M9 13h7 M9 17h5", stamp: null },
  credit: { icon: "M5 12h14 M12 5l-7 7 7 7", stamp: "CREDIT" },
};
const typeOf = (t = "") => {
  const x = t.toLowerCase();
  if (x.includes("quot")) return "quotation";
  if (x.includes("receipt")) return "receipt";
  if (x.includes("credit")) return "credit";
  if (x.includes("invoice")) return "invoice";
  if (x.includes("payslip")) return "payslip";
  if (x.includes("books")) return "books";
  if (x.includes("report")) return "report";
  return "statement";
};
const TAGLINE = "Ethics at Heart, Value in Hand.";

/** The paper every document sits on: logo and the document's own coloured band at the top, the company line and
 *  tagline at the bottom. Everything else on the page (menus, buttons) is hidden when printed or saved as PDF. */
export function DocSheet({ division, title, number, subtitle, aside, type, children }) {
  const w = worldOf(division),
    k = type || typeOf(title),
    T = DOC_TYPES[k];
  return (
    <article data-doc={w} data-type={k} className="doc mx-auto w-full max-w-3xl">
      <header className="doc-head">
        <div className="doc-brand">
          <img src={`/brand/logo-${w}.svg`} alt={NAMES[w]} className="h-11 w-auto sm:h-14" />
          <span className="doc-tagline">{TAGLINE}</span>
        </div>
        <div className="doc-banner">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="doc-banner-icon">
            <path d={T.icon} />
          </svg>
          <div>
            <p className="doc-title">{title}</p>
            {number && <p className="doc-number">{number}</p>}
            {subtitle && <p className="doc-sub">{subtitle}</p>}
            {aside}
          </div>
        </div>
      </header>
      {T.stamp && (
        <p className="doc-stamp" aria-hidden="true">
          {T.stamp}
        </p>
      )}
      <div className="doc-body space-y-5">{children}</div>
      <footer className="doc-foot">
        <p className="doc-foot-line">
          <span>{NAMES[w] === NAMES.group ? "Zulhaco Horizon Ltd" : `${NAMES[w]} · Zulhaco Horizon Ltd`}</span>
          <span>Kaduna, Nigeria</span>
        </p>
        <p className="doc-foot-band">{TAGLINE}</p>
      </footer>
    </article>
  );
}

/** An outlined card with a small label. */
export const DocCard = ({ label, className = "", children }) => (
  <section className={`doc-card ${className}`}>
    {label && <p className="doc-label doc-tab">{label}</p>}
    {children}
  </section>
);

/** A simple ruled table: first column left, the rest right-aligned figures. */
export function DocTable({ columns, rows, empty = "None" }) {
  return (
    <div className="doc-scroll">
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
    </div>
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
  type,
  children,
}) {
  return (
    <DocSheet division={division} title={title} number={number} type={type}>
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
        <section className="doc-note">
          <p className="doc-label">{footerLabel}</p>
          <p className="whitespace-pre-wrap">{footer}</p>
        </section>
      )}
    </DocSheet>
  );
}
