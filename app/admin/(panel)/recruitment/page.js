import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadRecruitment } from "@/lib/people-page";
import RecruitmentView from "@/components/admin/recruitment/RecruitmentView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recruitment" };
export default async function Recruitment() {
  const { jobs, apps, divisions, off, denied } = await loadRecruitment(await requireStaff("hr:recruitment"));
  if (denied || off) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Recruitment
        </h1>
        <p className="text-muted">Publish positions, then move applicants through your hiring stages.</p>
      </div>
      <RecruitmentView jobs={jobs} apps={apps} divisions={divisions} />
    </div>
  );
}
