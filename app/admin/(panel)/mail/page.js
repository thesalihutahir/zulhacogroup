import { requireStaff } from "@/lib/session";
import { loadMail } from "@/lib/mail";
import PageHead from "@/components/shell/PageHead";
import MailList from "@/components/admin/mail/MailList";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email" };

export default async function Mail({ searchParams }) {
  const staff = await requireStaff("mail:open"),
    q = await searchParams;
  const v = await loadMail(staff, { box: q.box, view: q.view });
  return (
    <div>
      <PageHead
        title="Email"
        action={
          v.boxes.length > 0 && (
            <Button href={`/admin/mail/new${v.box === "all" ? "" : `?box=${v.box}`}`} icon="edit" size="sm">
              New email
            </Button>
          )
        }
      />
      <MailList {...v} />
    </div>
  );
}
