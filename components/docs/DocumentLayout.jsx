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

/** Each kind of document is told apart at a glance by the block behind its big title, built only from the brand
 *  colours: a quotation is outlined, an invoice is solid in the division colour, a receipt is solid green with a PAID
 *  stamp, a payslip uses the division's accent, and internal papers (statements, books, reports) a soft fill. */
export const DOC_TYPES = {
  quotation: { stamp: null },
  invoice: { stamp: null },
  receipt: { stamp: "PAID" },
  payslip: { stamp: null },
  statement: { stamp: null },
  books: { stamp: null },
  report: { stamp: null },
  credit: { stamp: "CREDIT" },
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

/** The paper every document sits on: logo on the left, the big type block on the right, the company line at the
 *  bottom (or, for customer papers, the Questions / Payment / Terms columns). Menus and buttons never print. */
export function DocSheet({ division, title, number, subtitle, date, aside, type, foot, children }) {
  const w = worldOf(division),
    k = type || typeOf(title),
    T = DOC_TYPES[k];
  return (
    <article data-doc={w} data-type={k} className="doc mx-auto w-full max-w-3xl">
      <header className="doc-head">
        <img src={`/brand/logo-${w}.svg`} alt={NAMES[w]} className="doc-logo" />
        <div className="doc-titlebox">
          <p className="doc-title">{title}</p>
          {number && <p className="doc-number">{number}</p>}
          {date && <p className="doc-date">{date}</p>}
          {subtitle && <p className="doc-sub">{subtitle}</p>}
          {aside}
        </div>
      </header>
      {T.stamp && (
        <p className="doc-stamp" aria-hidden="true">
          {T.stamp}
        </p>
      )}
      <div className="doc-body space-y-5">{children}</div>
      <footer className="doc-foot">
        {foot?.length ? (
          <div className="doc-foot-cols">
            {foot.map(([label, lines]) => (
              <div key={label}>
                <p className="doc-foot-label">{label}</p>
                {lines.map((l, i) =>
                  Array.isArray(l) ? (
                    <p key={i} className="doc-kv">
                      <span>{l[0]}</span>
                      <span>{l[1]}</span>
                    </p>
                  ) : (
                    <p key={i}>{l}</p>
                  )
                )}
              </div>
            ))}
          </div>
        ) : null}
        <p className="doc-foot-line">
          <span>{w === "group" ? "Zulhaco Horizon Ltd" : `${NAMES[w]} · Zulhaco Horizon Ltd`}</span>
          <span>RC 7960361 · Kaduna, Nigeria</span>
        </p>
      </footer>
    </article>
  );
}

/** A plain block with a small coloured label (From, To, Notes). */
export const DocParty = ({ label, lines, className = "" }) => (
  <section className={`doc-party ${className}`}>
    <p className="doc-label">{label}</p>
    {lines.map((l, i) => (
      <p key={i} className={i === 0 ? "doc-party-name" : "doc-soft"}>
        {l}
      </p>
    ))}
  </section>
);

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

/** A business document: invoice, quote, receipt or payslip. `payment` is a list of [label, value] bank lines and
 *  `terms` a short paragraph; both go in the footer columns with the contact details. */
export default function DocumentLayout({
  division,
  title,
  number,
  date,
  meta = [],
  from,
  to,
  columns = ["Description", "Qty", "Unit price", "Amount"],
  rows = [],
  totals = [],
  notes,
  terms,
  payment,
  contact,
  thanks = "Thank you for your business",
  type,
  children,
}) {
  const foot = [
    ...(contact?.length ? [["Questions?", contact]] : []),
    ...(payment?.length ? [["Payment details", payment]] : []),
    ...(terms ? [["Terms and notes", [terms]]] : []),
  ];
  return (
    <DocSheet division={division} title={title} number={number} date={date} type={type} foot={foot}>
      <div className="doc-parties">
        <DocParty label="From" lines={from} />
        <DocParty label={to.label || "Billed to"} lines={to.lines} />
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
      {(totals.length > 0 || notes) && (
        <div className="doc-after">
          <div className="doc-notes">
            {notes && (
              <>
                <p className="doc-label">Note</p>
                <p className="whitespace-pre-wrap">{notes}</p>
              </>
            )}
          </div>
          {totals.length > 0 && <DocTotals totals={totals} />}
        </div>
      )}
      {children}
      {thanks && <p className="doc-thanks">{thanks}</p>}
    </DocSheet>
  );
}
