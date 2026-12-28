import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPerson } from "@/lib/access-page";
import PageHead from "@/components/shell/PageHead";
import PersonForm from "@/components/admin/people/PersonForm";

export const metadata = { title: "Staff and positions" };

/** One person: their position, and what they can do (approved 27 Dec 2026). uid "new" = add someone. */
export default async function Person({ params }) {
  const me = await requireStaff("users:view");
  const v = await loadPerson(me, (await params).uid);
  if (!v) notFound();
  const { person } = v;
  return (
    <div>
      <PageHead
        title={person ? person.name || person.email : "Add a person"}
        sub={person ? person.positions : undefined}
      />
      <PersonForm
        key={person ? `${person.uid}:${person.on}:${person.positions}:${person.active}:${person.mailName}` : "new"}
        person={person}
        self={person?.uid === me.uid}
        roles={v.roles}
        assignable={v.assignable}
        switches={v.switches}
        canSetDirector={v.canSetDirector}
        mailTaken={v.mailTaken}
      />
    </div>
  );
}
