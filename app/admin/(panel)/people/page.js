import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPeople } from "@/lib/people-page";
import PeopleView from "@/components/admin/people/PeopleView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "People" };
export default async function People() {
  const v = await loadPeople(await requireStaff("hr:staff_view"));
  if (v.denied || v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead title="Staff details" />
      <PeopleView {...v} />
    </div>
  );
}
