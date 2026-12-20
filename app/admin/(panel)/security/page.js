import { requireStaff } from "@/lib/session";
import { loadSecurity } from "@/lib/me-page";
import SecurityPanel from "@/components/security/SecurityPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Security" };
export default async function Security() {
  const s = await loadSecurity(await requireStaff());
  return (
    <div className="space-y-5">
      <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">Security</h1>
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
