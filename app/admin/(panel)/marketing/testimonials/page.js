import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadFeedback } from "@/lib/marketing-page";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import TestimonialQueue from "@/components/admin/marketing/TestimonialQueue";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer feedback" };
export default async function Testimonials() {
  const staff = await requireStaff("marketing:testimonials");
  const tabs = await marketingGate(staff);
  const v = await loadFeedback(staff);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Customer feedback
        </h1>
        <p className="text-muted">Only feedback you approve appears on the website.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <TestimonialQueue items={v.items} canEdit={v.canEdit} divisionNames={v.divisionNames} />
    </div>
  );
}
