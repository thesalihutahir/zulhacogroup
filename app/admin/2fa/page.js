import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/session";
import MfaChallenge from "@/components/security/MfaChallenge";
import ThemeToggle from "@/components/theme/ThemeToggle";
import WorldLogo from "@/components/shell/WorldLogo";

export const metadata = { title: "Two-factor sign-in", robots: { index: false, follow: false } };
export default async function TwoFactor() {
  const s = await getStaffSession();
  if (!s || s.staff !== true) redirect("/admin/login");
  if (s.mfa !== "pending") redirect("/admin");
  return (
    <main data-world="group" className="relative grid min-h-screen place-items-center px-5 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>
      <div className="flex w-full max-w-sm flex-col items-center gap-10">
        <WorldLogo shape="stacked" className="h-[120px]" />
        <MfaChallenge />
      </div>
    </main>
  );
}
