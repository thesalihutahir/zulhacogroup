import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadConversation, loadInbox } from "@/lib/mail-page";
import { sendersFor } from "@/lib/mail-send";
import MailApp from "@/components/admin/mail/MailApp";

export const dynamic = "force-dynamic";
const TITLE = { mine: "My Inbox", company: "Company Inbox", all: "All email" };
export const generateMetadata = async ({ params }) => ({ title: TITLE[(await params).box] || "Email" });
const one = (v, most = 100) => (typeof v === "string" ? v.slice(0, most) : "");

/** /admin/mail/mine, /admin/mail/company, and /admin/mail/all for searching both. ?box, view, q, filter, open=box/id */
export default async function Inbox({ params, searchParams }) {
  const { box: scope } = await params;
  if (!Object.hasOwn(TITLE, scope)) notFound();
  const staff = await requireStaff("mail:open"),
    s = await searchParams,
    q = one(s.q),
    filter = one(s.filter),
    [openBox, openId] = one(s.open, 200).split("/");
  const [data, opened, senders] = await Promise.all([
    loadInbox(staff, { scope, box: one(s.box) || "all", view: one(s.view) || "inbox", q, filter }),
    openId ? loadConversation(staff, openBox, openId) : null,
    sendersFor(staff),
  ]);
  if (!data.boxes.length) notFound();
  return (
    <MailApp
      data={data}
      scope={scope}
      q={q}
      filter={filter}
      opened={opened}
      senders={senders}
      address={data.boxes[0].address}
      now={Date.now()}
    />
  );
}
