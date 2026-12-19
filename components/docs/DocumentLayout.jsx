import site from "@/lib/site.json";
import { naira } from "@/lib/format";
import { qrSvg } from "@/lib/qr";

const DIVS = ["prints", "multimedia", "apparel", "aid"];
const worldOf = (d) => (DIVS.includes(d) ? d : "group");
const NAMES = {
  group: "Zulhaco Group",
  prints: "Zulhaco Prints",
  multimedia: "Zulhaco Multimedia",
  apparel: "Zulhaco Apparel",
  aid: "Zulhaco Aid",
};

/** Each kind of document is told apart from far away by its big title and the fill of its side panel, built only
 *  from the brand colours: quotation outlined, invoice solid division colour, receipt green with a PAID stamp, credit
 *  note red with a CREDIT stamp, payslip in the division accent, and statements, books and reports a light fill. */
export const DOC_TYPES = {
  quotation: { stamp: null },
  invoice: { stamp: null },
  receipt: { stamp: "PAID" },
  credit: { stamp: "CREDIT" },
  payslip: { stamp: null },
  statement: { stamp: null },
  books: { stamp: null },
  report: { stamp: null },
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
/** The reference in a file name: the document's own number, else its "… no." box, else the period in the subtitle. */
const refFor = (number, boxes, title, subtitle) => {
  if (number) return number;
  const first = String(title).toLowerCase().split(" ")[0];
  const refs = boxes.filter(([k]) => /\bno\.|number/i.test(k));
  const box = refs.find(([k]) => String(k).toLowerCase().startsWith(first)) || refs[0];
  return box ? box[1] : String(subtitle || "").split("·")[0];
};
/** A clear file name for Download, such as "Zulhaco-Prints_Invoice_INV-2026-0001.pdf". */
const fileName = (given, parts) =>
  `${(given ? [given] : parts)
    .filter(Boolean)
    .map((p) =>
      String(p)
        .trim()
        .replace(/[^A-Za-z0-9.-]+/g, "-")
        .replace(/^-+|-+$/g, "")
    )
    .filter(Boolean)
    .join("_")}.pdf`;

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
  thanks,
  terms,
  contact,
  children,
}) {
  const w = worldOf(division),
    k = type || typeOf(title),
    T = DOC_TYPES[k],
    svg = qr?.url ? await qrSvg(qr.url) : null,
    len = String(title).length;
  const c = contact || {
    email: site.company.email,
    phones: site.company.phones,
    address: "A05 Clara Street, Rafin Guza, Kaduna",
  };
  return (
    <div className="doc-wrap">
      <article
        data-doc={w}
        data-type={k}
        data-file={fileName(file, [NAMES[w], title, refFor(number, boxes, title, subtitle)])}
        className="doc mx-auto w-full max-w-3xl"
      >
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
              <img src={`/brand/logo-${w}.svg`} alt="" className="doc-logo" />
              <div>
                <p className="doc-brandname">{NAMES[w]}</p>
                <p className="doc-soft">
                  {site.company.legal} · {site.company.rc}
                </p>
              </div>
            </div>
            <div>
              <h2 className={`doc-title ${len <= 7 ? "" : len <= 9 ? "mid" : "long"}`}>{title}</h2>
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
        {T.stamp && (
          <p className="doc-stamp" aria-hidden="true">
            {T.stamp}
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
              {c.email}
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
          <p className="doc-foot-line">
            {w === "group" ? site.company.legal : `${NAMES[w]} is a division of ${site.company.legal}`} ·{" "}
            {site.company.rc}
          </p>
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
                <p className="doc-label">Note</p>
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
