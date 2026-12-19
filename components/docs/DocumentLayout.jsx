import { naira } from "@/lib/format";

/** A printable business document (invoice, quote, receipt, payslip). Always white, like paper; hides everything else when printed. */
export default function DocumentLayout({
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
  children,
}) {
  return (
    <article className="mx-auto w-full max-w-3xl rounded-card bg-white p-6 text-[#0C1D32] shadow-md ring-1 ring-black/10 sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-6">
        <img src="/brand/logo-group.svg" alt="Zulhaco Group" className="h-14 w-auto" />
        <div className="text-right">
          <p className="text-3xl uppercase tracking-[0.12em] text-[#0C1D32]/70">{title}</p>
          {number && <p className="text-lg">{number}</p>}
        </div>
      </header>
      <div className="mb-8 grid gap-6 sm:grid-cols-2">
        <div className="text-sm leading-relaxed">
          <p className="mb-1 text-xs uppercase tracking-widest text-[#0C1D32]/60">From</p>
          {from.map((l, i) => (
            <p key={i} className={i === 0 ? "text-base" : ""}>
              {l}
            </p>
          ))}
        </div>
        <div className="text-sm leading-relaxed sm:text-right">
          <p className="mb-1 text-xs uppercase tracking-widest text-[#0C1D32]/60">{to.label || "To"}</p>
          {to.lines.map((l, i) => (
            <p key={i} className={i === 0 ? "text-base" : ""}>
              {l}
            </p>
          ))}
        </div>
      </div>
      {meta.length > 0 && (
        <dl className="mb-8 grid gap-3 rounded-2xl bg-[#0C1D32]/5 p-4 text-sm sm:grid-cols-4">
          {meta.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs uppercase tracking-widest text-[#0C1D32]/60">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {rows.length > 0 && (
        <table className="mb-6 w-full text-sm">
          <thead>
            <tr className="border-b-2 border-[#0C1D32]/70 text-left text-xs uppercase tracking-widest">
              {columns.map((c, i) => (
                <th key={c} className={`py-2 font-normal ${i > 0 ? "text-right" : ""}`}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, n) => (
              <tr key={n} className="border-b border-[#0C1D32]/15 align-top">
                {r.map((c, i) => (
                  <td key={i} className={`py-2.5 ${i > 0 ? "text-right" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {totals.length > 0 && (
        <div className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
          {totals.map(([k, v, strong], i) => (
            <div
              key={i}
              className={`flex justify-between gap-6 ${strong ? "border-t-2 border-[#0C1D32]/70 pt-2 text-lg" : ""}`}
            >
              <span>{k}</span>
              <span>{typeof v === "number" ? naira(v) : v}</span>
            </div>
          ))}
        </div>
      )}
      {children}
      {notes && <p className="mt-8 whitespace-pre-wrap text-sm text-[#0C1D32]/80">{notes}</p>}
      {footer && (
        <footer className="mt-10 border-t border-[#0C1D32]/20 pt-4 text-xs leading-relaxed text-[#0C1D32]/70">
          {footer}
        </footer>
      )}
    </article>
  );
}
