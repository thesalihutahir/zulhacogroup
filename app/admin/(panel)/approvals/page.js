import Link from "@/components/ui/Link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadApprovals } from "@/lib/approvals-page";
import ApproveQuote from "@/components/admin/ApproveQuote";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Price cuts" };

/** Quotes waiting for this person's approval. Executives approve here without opening the request queue. */
export default async function Approvals() {
  const rows = await loadApprovals(await requireStaff());
  if (!rows) redirect("/admin?denied=1");
  return (
    <div className="space-y-5">
      <PageHead title="Price cuts" sub="Quotes below the list price, waiting for a director." />
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((q) => (
            <li key={q.id} className="rounded-card bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {q.canOpen ? (
                      <Link href={`/admin/jobs/${q.requestId}`} className="underline">
                        {q.ref}
                      </Link>
                    ) : (
                      q.ref
                    )}
                    <span className="ml-2 text-sm font-normal text-muted">{q.divisionLabel}</span>
                  </p>
                  <p className="text-sm text-muted">{q.line}</p>
                </div>
                <div className="sm:text-right">
                  <p className="text-lg font-semibold tabular-nums">{q.total}</p>
                  {q.less && <p className="text-sm text-warning-fg">{q.less}</p>}
                </div>
              </div>
              <ul className="mt-3 divide-y divide-ink/10 text-sm">
                {q.items.map((it, i) => (
                  <li key={i} className="flex justify-between gap-3 py-1.5">
                    <span className="min-w-0">
                      {it.description} <span className="text-muted">× {it.qty}</span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      {it.amount}
                      {it.list && <span className="block text-xs text-muted">List price {it.list}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {q.notes && <p className="mt-2 text-sm text-muted">{q.notes}</p>}
              {q.override && (
                <p className="mt-2 rounded-row bg-warning-bg px-3 py-2 text-sm text-warning-fg">{q.override}</p>
              )}
              <div className="mt-3">
                {q.ok ? (
                  <ApproveQuote id={q.id} quoteRef={q.ref} completes={q.completes} />
                ) : (
                  <p className="text-sm text-muted">{q.reason}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-card p-5 text-muted shadow-sm">Nothing is waiting for your approval.</p>
      )}
    </div>
  );
}
