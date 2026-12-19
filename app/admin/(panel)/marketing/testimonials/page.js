import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadTestimonials } from "@/lib/marketing";
import { can, visibleDivisions } from "@/lib/rbac";
import { divisions } from "@/lib/content";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import TestimonialQueue from "@/components/admin/marketing/TestimonialQueue";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer feedback" };
export default async function Testimonials() {
  const staff = await requireStaff("marketing:testimonials");
  const tabs = await marketingGate(staff),
    vis = visibleDivisions(staff, "marketing:testimonials");
  const items = (await loadTestimonials())
    .filter((t) => !vis || vis.includes(t.division))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((t) => ({
      id: t.id,
      ref: t.ref,
      division: t.division,
      rating: t.rating,
      text: t.text,
      name: t.name || "",
      status: t.status,
    }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Customer feedback</h1>
        <p className="text-muted">Only feedback you approve appears on the website.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <TestimonialQueue
        items={items}
        canEdit={can(staff, "marketing:testimonials")}
        divisionNames={Object.fromEntries(divisions.map((d) => [d.slug, d.name]))}
      />
    </div>
  );
}
