import { requireStaff } from "@/lib/session";
import { loadSecurity } from "@/lib/me-page";
import SecurityPanel from "@/components/security/SecurityPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Security" };
export default async function Security() {
  const s = await loadSecurity(await requireStaff());
  return (
    <div className="space-y-5">
      <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Security</h1>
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
