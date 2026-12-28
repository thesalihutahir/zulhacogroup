import { requireStaff } from "@/lib/session";
import { loadFeedback } from "@/lib/marketing-page";
import FeedbackList from "@/components/admin/customers/FeedbackList";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feedback" };

export default async function Feedback() {
  const v = await loadFeedback(await requireStaff("customers:view"));
  return (
    <div>
      <PageHead title="Feedback" sub={v.sub} back="/admin/customers" />
      <FeedbackList items={v.items} canEdit={v.canEdit} />
    </div>
  );
}
