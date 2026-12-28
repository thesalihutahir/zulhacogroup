import { requireStaff } from "@/lib/session";
import { myBoxes } from "@/lib/mail";
import { addressOf } from "@/lib/core/mailboxes.js";
import PageHead from "@/components/shell/PageHead";
import Composer from "@/components/admin/mail/Composer";
import { EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "New email" };

export default async function NewMail({ searchParams }) {
  const staff = await requireStaff("mail:use"),
    q = await searchParams,
    boxes = myBoxes(staff).map((b) => ({ id: b.id, address: addressOf(b.id) }));
  return (
    <div className="max-w-3xl">
      <PageHead title="New email" back="/admin/mail" />
      {boxes.length ? (
        <Composer boxes={boxes} box={q.box} to={typeof q.to === "string" ? q.to : ""} />
      ) : (
        <EmptyState icon="mail" title="No address yet">
          None of the company’s addresses is yours to use.
        </EmptyState>
      )}
    </div>
  );
}
