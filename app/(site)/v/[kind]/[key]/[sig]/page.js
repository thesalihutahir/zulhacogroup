import { getStaff } from "@/lib/session";
import { checkCode } from "@/lib/verify-page";
import { Icon } from "@/components/ui/core";
import CollectButton from "@/components/docs/CollectButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check a document", robots: { index: false, follow: false } };

function Shell({ ok, title, sub, rows = [], children, paper = true }) {
  return (
    <div className="wrap pb-12 pt-8">
      <div className="mx-auto max-w-md space-y-4">
        <div className={`rounded-card p-5 ${ok ? "bg-success-bg text-success-fg" : "bg-danger-bg text-danger-fg"}`}>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Icon name={ok ? "check" : "alert"} size={20} />
            {title}
          </p>
          {sub && <p className="mt-1 text-sm">{sub}</p>}
        </div>
        {rows.length > 0 && (
          <dl className="divide-y divide-line rounded-card bg-card px-5 shadow-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {children}
        {paper && (
          <p className="text-sm text-muted">
            If anything here differs from the paper you hold, the paper has been changed. Call us on the numbers on our
            Contact page.
          </p>
        )}
      </div>
    </div>
  );
}

export default async function Verify({ params }) {
  const { kind, key: raw, sig } = await params;
  const v = await checkCode(kind, decodeURIComponent(raw), sig, ["o", "r"].includes(kind) ? await getStaff() : null);
  const c = v.collect;
  return (
    <Shell ok={v.ok} paper={v.paper} title={v.title} sub={v.sub} rows={v.rows}>
      {c &&
        (c.state === "done" ? (
          <p className="text-sm text-muted">This job is already marked as collected.</p>
        ) : c.state === "not_ready" ? (
          <p className="text-sm text-muted">This job is not marked Ready yet, so it cannot be handed over from here.</p>
        ) : (
          <>
            {c.owed && (
              <p className="rounded-card bg-warning-bg p-4 text-sm text-warning-fg">
                There is still {c.owed} to pay. Collect it before handing over. If it is not paid, the job closes and
                the amount is recorded as owed.
              </p>
            )}
            <CollectButton id={c.id} code={sig} receipt={c.receipt} />
          </>
        ))}
    </Shell>
  );
}
