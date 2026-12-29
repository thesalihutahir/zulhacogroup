import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadConversation } from "@/lib/mail-page";
import { sendersFor } from "@/lib/mail-send";
import Conversation from "@/components/admin/mail/Conversation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email" };

export default async function MailPage({ params }) {
  const staff = await requireStaff("mail:open"),
    { box, id } = await params;
  const [t, senders] = await Promise.all([loadConversation(staff, box, id), sendersFor(staff)]);
  if (!t) notFound();
  return (
    <Conversation key={t.id} t={t} senders={senders} back={t.company ? "/admin/mail/company" : "/admin/mail/mine"} />
  );
}
