import { requireStaff } from "@/lib/session";
import { visibleDivisions } from "@/lib/rbac";
import { divisions, getServices } from "@/lib/content";
import NewRequestForm from "@/components/admin/NewRequestForm";
import { db, firebaseReady } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "New request" };
export default async function NewRequest({ searchParams }) {
  const staff = await requireStaff("requests:create");
  const vis = visibleDivisions(staff, "requests:create");
  const allowed = divisions.filter((d) => !vis || vis.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name }));
  const leadId = String((await searchParams)?.lead || "");
  const ld = leadId && firebaseReady() ? await db().collection("leads").doc(leadId).get() : null;
  const lead = ld?.exists
    ? { id: ld.id, name: ld.data().name, phone: ld.data().phone, need: ld.data().need, division: ld.data().division }
    : null;
  const services = (await getServices()).map((s) => ({ slug: s.slug, title: s.title, division: s.division }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">New request</h1>
        <p className="text-muted">
          Record a customer who walked in, phoned or messaged. They can be sent a quote like any other request.
        </p>
      </div>
      <NewRequestForm divisions={allowed} services={services} lead={lead} />
    </div>
  );
}
