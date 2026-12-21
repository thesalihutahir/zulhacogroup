import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPeople } from "@/lib/people-page";
import PeopleView from "@/components/admin/people/PeopleView";

export const dynamic = "force-dynamic";
export const metadata = { title: "People" };
export default async function People() {
  const v = await loadPeople(await requireStaff("hr:staff_view"));
  if (v.denied || v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">People</h1>
        <p className="text-muted">Your team directory.</p>
      </div>
      <PeopleView {...v} />
    </div>
  );
}
