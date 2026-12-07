import { requireStaff } from "@/lib/session";
import AdminShell from "@/components/shell/AdminShell";
import { getSettings } from "@/lib/settings";

export const metadata = { title: { default: "Admin", template: "%s | Zulhaco Admin" }, robots: { index: false, follow: false } };

export default async function PanelLayout({ children }) {
  const staff = await requireStaff();
  const settings = await getSettings();
  return <AdminShell staff={staff} modules={settings.modules}>{children}</AdminShell>;
}
