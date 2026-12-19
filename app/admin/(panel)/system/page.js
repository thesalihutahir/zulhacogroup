import { requireStaff } from "@/lib/session";
import { loadDashData } from "@/lib/dash";
import { configStatus } from "@/lib/config-check";
import { SystemDash } from "@/components/dashboards/dashboards";
import { Badge, Icon } from "@/components/ui/core";
import { protectedUid } from "@/lib/roles-store";
import { getStatus, preview } from "@/lib/testdata";
import TestDataPanel from "@/components/admin/TestDataPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "System health" };
export default async function System() {
  const me = await requireStaff("system:view");
  const [data, cfg] = [await loadDashData(me, "system"), configStatus()];
  const owner = me.uid === protectedUid();
  const [tdStatus, tdPreview] = owner ? await Promise.all([getStatus(), preview()]) : [null, null];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">System health</h1>
        <p className="text-muted">
          Background jobs, email delivery, uploads and which services are configured. Values of keys are never shown.
        </p>
      </div>
      <SystemDash data={data} />
      <section className="rounded-card bg-card p-5 shadow-sm sm:p-6">
        <h2 className="mb-3 !text-[1.0625rem] !font-semibold">Configuration</h2>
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
