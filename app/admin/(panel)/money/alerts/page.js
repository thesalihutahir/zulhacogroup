import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadAlerts } from "@/lib/moniepoint";
import PageHead from "@/components/shell/PageHead";
import { Badge } from "@/components/ui/core";
import Refresh from "@/components/admin/money/Refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Moniepoint alerts" };

/** What Moniepoint has told the website, word for word. A test page: nothing here changes an invoice or the books. */
export default async function Alerts() {
  const d = await loadAlerts(await requireStaff());
  if (!d) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead
        title="Moniepoint alerts"
        sub="A test. Nothing here changes an invoice or the books."
        back="/admin/money"
        action={<Refresh />}
      />
      <div className="max-w-3xl space-y-4">
        <Badge tone={d.ready ? "success" : "warning"} dot>
          {d.ready ? "Secret key is set" : "Secret key is not set yet"}
        </Badge>
        {!d.rows.length && <p className="rounded-card bg-card p-[18px] shadow-sm">No alert has arrived yet.</p>}
        {d.rows.map((a) => (
          <section key={a.id} className="rounded-card bg-card p-[18px] shadow-sm">
            <h2 className="break-words !text-base font-semibold">{a.type}</h2>
            <p className="mb-3 text-muted">{a.when}</p>
            <pre className="whitespace-pre-wrap rounded-2xl bg-tint px-4 py-3 text-sm [overflow-wrap:anywhere]">
              {a.text}
            </pre>
          </section>
        ))}
      </div>
    </div>
  );
}
