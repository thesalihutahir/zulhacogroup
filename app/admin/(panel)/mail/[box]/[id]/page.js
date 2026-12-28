import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadMailThread } from "@/lib/mail";
import PageHead from "@/components/shell/PageHead";
import MailThread from "@/components/admin/mail/MailThread";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email" };

export default async function MailPage({ params }) {
  const staff = await requireStaff("mail:open"),
    { box, id } = await params;
  const t = await loadMailThread(staff, box, id);
  if (!t) notFound();
  return (
    <div className="max-w-3xl">
      <PageHead title={t.subject} sub={t.box.address} back="/admin/mail" />
      <MailThread t={t} />
    </div>
  );
}
