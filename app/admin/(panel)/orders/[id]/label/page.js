import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadJobLabel } from "@/lib/doc-pages";
import PageHead from "@/components/shell/PageHead";
import LabelDesk from "@/components/admin/jobs/LabelDesk";
import { Lines } from "@/components/admin/jobs/parts";

export const metadata = { title: "Job label" };

/** Labels to stick on finished work, from the counter's 80 mm roll printer. Staff scan one to open the job. */
export default async function JobLabel({ params }) {
  const staff = await requireStaff("orders:view");
  const { id } = await params;
  const l = await loadJobLabel(staff, id);
  if (l.missing) notFound();
  return (
    <div>
      <PageHead title="Job label" sub={`${l.ref}, for the 80 mm roll printer`} back={`/admin/jobs/${l.id}`} />
      <div className="max-w-xl space-y-3">
        <Lines className="rounded-card bg-card p-[18px] shadow-sm" rows={l.lines} />
        <LabelDesk id={l.id} />
      </div>
    </div>
  );
}
