import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPayRun } from "@/lib/payroll-page";
import RunView from "@/components/admin/payroll/RunView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pay run" };
export default async function RunPage({ params }) {
  const v = await loadPayRun(await requireStaff(), (await params).id);
  if (v.off) redirect("/admin");
  if (v.denied) redirect("/admin?denied=1");
  if (v.missing) notFound();
  return (
    <div>
      <PageHead title={v.title} sub={`Prepared by ${v.run.createdBy}`} back="/admin/payroll" />
      <RunView {...v} />
    </div>
  );
}
