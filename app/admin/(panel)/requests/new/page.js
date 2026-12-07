import { requireStaff } from "@/lib/session";
import { visibleDivisions } from "@/lib/rbac";
import { divisions, getServices } from "@/lib/content";
import NewRequestForm from "@/components/admin/NewRequestForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "New request" };
export default async function NewRequest() {
  const staff = await requireStaff("requests:create");
  const vis = visibleDivisions(staff, "requests:create");
  const allowed = divisions.filter((d) => !vis || vis.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name }));
  const services = (await getServices()).map((s) => ({ slug: s.slug, title: s.title, division: s.division }));
  return (<div className="space-y-5"><div><h1 className="!text-3xl">New request</h1><p className="text-muted">Record a customer who walked in, phoned or messaged. They can be sent a quote like any other request.</p></div><NewRequestForm divisions={allowed} services={services} /></div>);
}
