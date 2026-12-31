import { adminUrl } from "@/lib/core/division-address.js";
import { verifyPath } from "@/lib/verify";
import { checkCode } from "@/lib/verify-page";
import { Button, Icon } from "@/components/ui/core";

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
  const { kind, key: raw, sig } = await params,
    key = decodeURIComponent(raw);
  // Nobody is staff on the public pages: a job is handed over in the admin, which this page only leads to.
  const v = await checkCode(kind, key, sig, null);
  return (
    <Shell ok={v.ok} paper={v.paper} title={v.title} sub={v.sub} rows={v.rows}>
      {v.ok && ["o", "r"].includes(kind) && (
        <div className="space-y-2">
          <p className="text-sm text-muted">For Zulhaco staff only:</p>
          <Button variant="outline" href={adminUrl(`/admin/scan?code=${encodeURIComponent(verifyPath(kind, key))}`)}>
            Hand over in the admin
          </Button>
        </div>
      )}
    </Shell>
  );
}
