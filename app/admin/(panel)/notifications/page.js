import { requireStaff } from "@/lib/session";
import Inbox from "@/components/shell/Inbox";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  await requireStaff();
  return <Inbox />;
}
