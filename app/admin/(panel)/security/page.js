import { requireStaff } from "@/lib/session";
import { getSecurity } from "@/lib/mfa";
import { getSettings } from "@/lib/settings";
import { requiresMfa } from "@/lib/core/totp.js";
import SecurityPanel from "@/components/security/SecurityPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Security" };
export default async function Security() {
  const staff = await requireStaff(),
    [sec, settings] = await Promise.all([getSecurity(staff.uid), getSettings()]);
  return (
    <div className="space-y-5">
      <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Security</h1>
      <SecurityPanel
        enabled={!!sec?.enabled}
        recoveryLeft={(sec?.recovery || []).length}
        enrolledOn={sec?.enrolledAt ? new Date(sec.enrolledAt).toLocaleDateString("en-GB") : ""}
        policy={requiresMfa(settings.require2fa, staff)}
        forced={!!staff.mustEnroll}
      />
    </div>
  );
}
