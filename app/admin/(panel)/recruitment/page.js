import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import RecruitmentView from "@/components/admin/recruitment/RecruitmentView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recruitment" };
export default async function Recruitment() {
  await requireStaff("hr:recruitment");
  if (!moduleOn(await getSettings(), "recruitment")) redirect("/admin");
  const [js, as, fs] = await Promise.all([
    db().collection("jobs").limit(200).get(),
    db().collection("applications").orderBy("createdAt", "desc").limit(400).get(),
    db().collection("files").where("kind", "==", "application").limit(800).get(),
  ]);
  const files = {};
  fs.docs.map(snap).forEach((f) => {
    (files[f.requestId] ||= []).push({ id: f.id, name: f.name, status: f.status });
  });
  const jobs = js.docs
    .map(snap)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((j) => ({
      id: j.id,
      title: j.title,
      division: j.division,
      type: j.type,
      location: j.location || "",
      summary: j.summary || "",
      description: j.description || "",
      requirements: j.requirements || "",
      closingDate: j.closingDate || "",
      published: !!j.published,
    }));
  const apps = as.docs.map(snap).map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    phone: a.phone,
    cover: a.cover || "",
    jobId: a.jobId,
    jobTitle: a.jobTitle,
    stage: a.stage,
    createdMs: a.createdMs,
    notes: a.notes || [],
    files: files[a.id] || [],
  }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Recruitment</h1>
        <p className="text-muted">Publish positions, then move applicants through your hiring stages.</p>
      </div>
      <RecruitmentView jobs={jobs} apps={apps} divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))} />
    </div>
  );
}
