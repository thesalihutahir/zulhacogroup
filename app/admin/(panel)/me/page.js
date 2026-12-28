import { requireStaff } from "@/lib/session";
import { isSystemAccount } from "@/lib/core/roles.js";
import { loadMyPay, loadMyProfile, loadSecurity } from "@/lib/me-page";
import MyProfile from "@/components/admin/people/MyProfile";
import MyPay from "@/components/admin/payroll/MyPay";
import AlertSettings from "@/components/AlertSettings";
import SecurityPanel from "@/components/security/SecurityPanel";
import PageHead from "@/components/shell/PageHead";
import { Head } from "@/components/ui/rows";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Profile" };

/** Everything about the person signed in, on one page (28 Dec 2026): details, pay, password and second step, and this
 *  device's notifications. /admin/me/pay and /admin/security lead here. */
export default async function Me() {
  const staff = await requireStaff();
  const [{ me, profile, managerName }, slips, security] = await Promise.all([
    loadMyProfile(staff),
    isSystemAccount(staff) ? null : loadMyPay(staff),
    loadSecurity(staff),
  ]);
  return (
    <div>
      <PageHead title="My Profile" />
      <div className="max-w-3xl">
        <MyProfile me={me} profile={profile} managerName={managerName} />
        {slips && (
          <section id="pay" className="scroll-mt-4">
            <MyPay slips={slips} name={me.name} />
          </section>
        )}
        <section id="security" className="scroll-mt-4">
          <Head title="Password and second step" />
          <SecurityPanel {...security} email={me.email} />
        </section>
        <Head title="Notifications and sounds" />
        <AlertSettings admin />
      </div>
    </div>
  );
}
