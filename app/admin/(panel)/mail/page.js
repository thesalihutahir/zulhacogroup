import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadMailHome } from "@/lib/mail";
import MailHome from "@/components/admin/mail/MailHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email" };

/** My Inbox and Company Inbox. */
export default async function Mail({ searchParams }) {
  const staff = await requireStaff("mail:open"),
    q = await searchParams;
  if (q.box) redirect(`/admin/mail/company?box=${encodeURIComponent(q.box)}`); // addresses from before there were two
  return <MailHome {...await loadMailHome(staff)} now={Date.now()} />;
}
