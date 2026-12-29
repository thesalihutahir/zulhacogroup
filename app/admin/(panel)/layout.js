import { requireStaff } from "@/lib/session";
import PageHead from "@/components/shell/PageHead";
import AdminShell from "@/components/shell/AdminShell";
import { getSettings } from "@/lib/settings";
import { getSecurity } from "@/lib/mfa";
import SecurityPanel from "@/components/security/SecurityPanel";
import LiveUpdates from "@/components/live/LiveUpdates";
import AdminApp from "@/components/admin/AdminApp";
import Outgoing from "@/components/admin/mail/Outgoing";

export const metadata = {
  title: { default: "Admin", template: "%s | Zulhaco Admin" },
  robots: { index: false, follow: false },
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "Zulhaco Admin", statusBarStyle: "black-translucent" },
};

export default async function PanelLayout({ children }) {
  const staff = await requireStaff();
  const settings = await getSettings();
  if (staff.mustEnroll) {
    const sec = await getSecurity(staff.uid);
    return (
      <AdminShell staff={staff} modules={{}}>
        <div className="space-y-5">
          <PageHead title="Set up two-factor sign-in" />
          <SecurityPanel enabled={!!sec?.enabled} recoveryLeft={0} enrolledOn="" policy forced />
        </div>
      </AdminShell>
    );
  }
  return (
    <AdminShell staff={staff} modules={settings.modules}>
      <AdminApp />
      <LiveUpdates side="staff" />
      {children}
      <Outgoing />
    </AdminShell>
  );
}
