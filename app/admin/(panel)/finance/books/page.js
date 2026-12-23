import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadBooksPage } from "@/lib/books-page";
import { DocSheet, DocCard, DocTable } from "@/components/docs/DocumentLayout";
import BooksControls from "@/components/admin/finance/BooksControls";
import { Badge } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Monthly books" };

function Part({ p }) {
  if (p.kind === "soft") return <p className="doc-soft">{p.text}</p>;
  if (p.kind === "meta")
    return (
      <dl className="doc-meta">
        {p.items.map(([l, v]) => (
          <div key={l}>
            <dt>{l}</dt>
            <dd className="tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    );
  const t = <DocTable columns={p.columns} rows={p.rows} {...(p.empty ? { empty: p.empty } : {})} />;
  return p.label ? (
    <div className="mb-4">
      <p className="doc-label">{p.label}</p>
      {t}
    </div>
  ) : (
    t
  );
}

export default async function Books({ searchParams }) {
  const staff = await requireStaff();
  const v = await loadBooksPage(staff, (await searchParams) || {});
  if (v.denied) redirect("/admin?denied=1");
  if (v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <div className="space-y-1 print:hidden">
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Monthly books
        </h1>
        <p className="text-muted">
          Every book the company keeps, made from the ledger. They are prepared automatically on the last day of each
          month at 11:30 pm and can be downloaded at any time.
        </p>
      </div>
      <BooksControls
        month={v.month}
        scope={v.scope}
        months={v.months}
        scopes={v.scopes}
        prepared={v.prepared}
        canPrepare={v.canPrepare}
      />
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {v.badges.map((b) => (
          <Badge key={b.label} tone={b.tone} dot>
            {b.label}
          </Badge>
        ))}
      </div>
      <div className="rounded-card bg-card p-4 shadow-sm print:hidden">
        <p className="mb-2 font-medium">Download as spreadsheets</p>
        <div className="flex flex-wrap gap-2">
          {v.downloads.map((x) => (
            <a key={x.id} href={x.href} className="rounded-full bg-tint px-3 py-1.5 text-sm no-underline">
              {x.label}
            </a>
          ))}
        </div>
      </div>
      {v.check && (
        <p className="text-sm text-muted print:hidden">
          Check code for this frozen copy: <strong className="text-fg">{v.check}</strong>. A printed copy with the same
          code matches these books.
        </p>
      )}
      <DocSheet {...v.sheet}>
        {v.blocks.map((b, i) =>
          b.kind === "cards" ? (
            <div key={i} className="grid gap-3 sm:grid-cols-3 print:grid-cols-3">
              {b.items.map((c) => (
                <DocCard key={c.label} label={c.label}>
                  <p className="text-xl font-semibold tabular-nums">{c.value}</p>
                </DocCard>
              ))}
            </div>
          ) : b.kind === "label" ? (
            <p key={i} className="doc-label">
              {b.text}
            </p>
          ) : (
            <section key={i}>
              <h3>{b.heading}</h3>
              {b.parts.map((p, n) => (
                <Part key={n} p={p} />
              ))}
            </section>
          )
        )}
      </DocSheet>
    </div>
  );
}
