import site from "@/lib/site.json";
import { naira } from "@/lib/format";
import { qrSvg } from "@/lib/qr";

import { sheetData } from "@/lib/core/doc-sheet.js";

export { DOC_TYPES } from "@/lib/core/doc-sheet.js";
const ICONS = {
  mail: "M3 5h18v14H3z M3 7l9 6 9-6",
  phone: "M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2",
  pin: "M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z M12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
};
const Glyph = ({ d }) => (
  <span className="doc-glyph" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={d} />
    </svg>
  </span>
);
/** The paper every document sits on. Top: the side panel (QR code, dates, who it is for) and, beside it, the logo,
 *  the big title, a white box with two key numbers and a short block such as payment details. Bottom: a thank-you
 *  line with terms, and the contact details. Menus and buttons never print. */
export async function DocSheet({
  file,
  division,
  title,
  type,
  number,
  subtitle,
  panel = [],
  to,
  boxes = [],
  side,
  qr,
  card,
  stamp,
  thanks,
  terms,
  contact,
  children,
}) {
  const d = sheetData(
      {
        file,
        division,
        title,
        type,
        number,
        subtitle,
        panel,
        to,
        boxes,
        side,
        qr,
        card,
        stamp,
        thanks,
        terms,
        contact,
      },
      site.company
    ),
    w = d.world,
    k = d.type,
    svg = qr?.url ? await qrSvg(qr.url) : null,
    c = d.contact;
  return (
    <div className="doc-wrap">
      <article data-doc={w} data-type={k} data-file={d.fileName} className="doc mx-auto w-full max-w-3xl">
        <div className="doc-top">
          <aside className="doc-panelcol">
            {svg && (
              <div className="doc-qr" role="img" aria-label={qr.caption || "QR code"}>
                <span dangerouslySetInnerHTML={{ __html: svg }} />
              </div>
            )}
            <div className={`doc-panel ${svg ? "" : "no-qr"}`}>
              {number && (
                <div>
                  <p className="doc-k">Number</p>
                  <p>{number}</p>
                </div>
              )}
              {panel.map(([a, b]) => (
                <div key={a}>
                  <p className="doc-k">{a}</p>
                  <p>{b}</p>
                </div>
              ))}
              {to?.lines?.length > 0 && (
                <>
                  <span className="doc-rule" />
                  <div className="doc-to">
                    <p className="doc-k">{to.label || "To"}</p>
                    {to.lines.filter(Boolean).map((l, i) => (
                      <p key={i}>{l}</p>
                    ))}
                  </div>
                </>
              )}
              {qr?.caption && (
                <p className={`doc-qrnote${qr.code ? "" : " doc-qronly"}`}>
                  <span className="doc-qrcap">{qr.caption}</span>
                  {qr.code && <span className="doc-code">{qr.code}</span>}
                </p>
              )}
            </div>
          </aside>
          <div className="doc-headcol">
            <div className="doc-brand">
              <img src={`/brand/logo-${w}.svg`} alt={d.name} className="doc-logo" />
              <p className="doc-soft">{d.company}</p>
            </div>
            <div>
              <h2 className={`doc-title ${d.titleSize}`}>{title}</h2>
              {subtitle && <p className="doc-sub">{subtitle}</p>}
            </div>
            {boxes.length > 0 && (
              <dl className="doc-boxes">
                {boxes.map(([a, b]) => (
                  <div key={a}>
                    <dt>{a}</dt>
                    <dd>{b}</dd>
                  </div>
                ))}
              </dl>
            )}
            {card && (
              <div className="doc-codecard">
                <p>
                  <span className="doc-soft">{card.label}</span>
                  <strong>{card.code}</strong>
                </p>
                {card.note && <p className="doc-soft">{card.note}</p>}
              </div>
            )}
            {side?.lines?.length > 0 && (
              <div className="doc-side">
                <div>
                  <p className="doc-strong doc-ink">{side.label}</p>
                  <span className="doc-rule ink" />
                </div>
                <div>
                  {side.lines.map((l, i) =>
                    Array.isArray(l) ? (
                      <p key={i} className="doc-kv">
                        <span>{l[0]}</span>
                        <span>{l[1]}</span>
                      </p>
                    ) : (
                      <p key={i} className={i === 0 ? "doc-strong" : ""}>
                        {l}
                      </p>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        {d.stamp && (
          <p className="doc-stamp" aria-hidden="true">
            {d.stamp}
          </p>
        )}
        <div className="doc-body space-y-5">{children}</div>
        <footer className="doc-foot">
          <div>
            {thanks && <p className="doc-thanks">{thanks}</p>}
            {terms && <p className="doc-soft">{terms}</p>}
          </div>
          <div className="doc-contact">
            <p>
              <Glyph d={ICONS.mail} />
              {[c.web, c.email].filter(Boolean).join(" · ")}
            </p>
            <p>
              <Glyph d={ICONS.phone} />
              {(c.phones || []).join(" · ")}
            </p>
            <p>
              <Glyph d={ICONS.pin} />
              {c.address}
            </p>
          </div>
          <p className="doc-foot-line">{d.footLine}</p>
        </footer>
      </article>
    </div>
  );
}

/** A small block with a coloured label, for report figures and comments. */
export const DocCard = ({ label, className = "", children }) => (
  <section className={`doc-card ${className}`}>
    {label && <p className="doc-label">{label}</p>}
    {children}
  </section>
);

/** Tables everywhere follow the Profit and Loss look: first column left, the rest right-aligned figures. */
export function DocTable({ columns, rows, empty = "None" }) {
  return (
    <div className="doc-scroll">
      <table className={`doc-table${columns.length > 2 ? " stack" : ""}`}>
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
                  <td key={i} className={i > 0 ? "num" : ""} data-label={columns[i]}>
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

/** Totals: plain lines, then the last strong line as a solid block. */
export const DocTotals = ({ totals }) => (
  <div className="doc-totals">
    {totals.map(([k, v, strong], i) => (
      <div key={i} className={strong ? "strong" : ""}>
        <span>{k}</span>
        <span className="num">{typeof v === "number" ? (v < 0 ? `−${naira(-v)}` : naira(v)) : v}</span>
      </div>
    ))}
  </div>
);

/** A business document: quotation, invoice, receipt, credit note or payslip. */
export default function DocumentLayout({
  columns = ["Description", "Qty", "Unit price", "Amount"],
  rows = [],
  totals = [],
  notes,
  noteTitle = "Note",
  children,
  ...sheet
}) {
  return (
    <DocSheet {...sheet}>
      {rows.length > 0 && <DocTable columns={columns} rows={rows} />}
      {(totals.length > 0 || notes) && (
        <div className="doc-after">
          <div className="doc-notes">
            {notes && (
              <>
                <p className="doc-label">{noteTitle}</p>
                <p className="whitespace-pre-wrap">{notes}</p>
              </>
            )}
          </div>
          {totals.length > 0 && <DocTotals totals={totals} />}
        </div>
      )}
      {children}
    </DocSheet>
  );
}
