import { requireStaff } from "@/lib/session";
import { loadSecurity } from "@/lib/me-page";
import SecurityPanel from "@/components/security/SecurityPanel";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Security" };
export default async function Security() {
  const s = await loadSecurity(await requireStaff());
  return (
    <div className="space-y-5">
      <PageHead title="Password and second step" />
      <SecurityPanel
        enabled={s.enabled}
        recoveryLeft={s.recoveryLeft}
        enrolledOn={s.enrolledOn}
        policy={s.policy}
        forced={s.forced}
      />
    </div>
  );
}
