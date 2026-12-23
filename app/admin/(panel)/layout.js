import { requireStaff } from "@/lib/session";
import AdminShell from "@/components/shell/AdminShell";
import { getSettings } from "@/lib/settings";
import { getSecurity } from "@/lib/mfa";
import SecurityPanel from "@/components/security/SecurityPanel";
import AdminApp from "@/components/admin/AdminApp";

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
          <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
            Set up two-factor sign-in
          </h1>
          <SecurityPanel enabled={!!sec?.enabled} recoveryLeft={0} enrolledOn="" policy forced />
        </div>
      </AdminShell>
    );
  }
  return (
    <AdminShell staff={staff} modules={settings.modules}>
      <AdminApp />
      {children}
    </AdminShell>
  );
}
