import { requireStaff } from "@/lib/session";
import { loadFeedback } from "@/lib/marketing-page";
import TestimonialQueue from "@/components/admin/marketing/TestimonialQueue";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer feedback" };
export default async function Testimonials() {
  const staff = await requireStaff("marketing:testimonials");
  const v = await loadFeedback(staff);
  return (
    <div className="space-y-5">
      <PageHead title="Customer feedback" sub="Only feedback you approve appears on the website." />
      <TestimonialQueue items={v.items} canEdit={v.canEdit} divisionNames={v.divisionNames} />
    </div>
  );
}
