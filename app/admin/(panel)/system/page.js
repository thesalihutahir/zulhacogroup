import { requireStaff } from "@/lib/session";
import { loadSystem } from "@/lib/system-page";
import { SystemDash } from "@/components/dashboards/dashboards";
import { Badge, Icon } from "@/components/ui/core";
import TestDataPanel from "@/components/admin/TestDataPanel";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "System health" };
export default async function System() {
  const me = await requireStaff("system:view");
  const { data, cfg, owner, tdStatus, tdPreview } = await loadSystem(me);
  return (
    <div className="space-y-6">
      <PageHead
        title="System health"
        sub="Background jobs, email, uploads and connected services. Keys are never shown."
      />
      <SystemDash data={data} />
      <section className="rounded-card bg-card p-5 shadow-sm sm:p-6">
        <h2 className="mb-3 !text-[1rem] !font-semibold">Configuration</h2>
        <ul className="divide-y divide-line">
          {cfg.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-3 [&>*:last-child]:shrink-0">
              <Icon
                name={c.ok ? "success" : c.need ? "error" : "info"}
                size={20}
                className={c.ok ? "text-success-fg" : c.need ? "text-danger-fg" : "text-muted"}
              />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {c.label}
                {c.note && <span className="ml-2 text-sm text-muted">{c.note}</span>}
              </span>
              <Badge tone={c.ok ? "success" : c.need ? "danger" : "neutral"}>
                {c.ok ? "Set" : c.need ? "Missing" : "Not set"}
              </Badge>
            </li>
          ))}
        </ul>
      </section>
      {owner && <TestDataPanel status={tdStatus} preview={tdPreview} />}
    </div>
  );
}
