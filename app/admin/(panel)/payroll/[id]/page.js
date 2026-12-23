import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPayRun } from "@/lib/payroll-page";
import RunView from "@/components/admin/payroll/RunView";
import { Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pay run" };
export default async function RunPage({ params }) {
  const v = await loadPayRun(await requireStaff(), (await params).id);
  if (v.off) redirect("/admin");
  if (v.denied) redirect("/admin?denied=1");
  if (v.missing) notFound();
  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/payroll" className="mb-2 inline-flex items-center gap-1 text-sm no-underline">
          <Icon name="left" size={14} />
          Payroll
        </Link>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          {v.run.label}
        </h1>
      </div>
      <RunView {...v} />
    </div>
  );
}
