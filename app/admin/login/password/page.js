import { SetPassword } from "@/components/AccountLinks";
import WorldLogo from "@/components/shell/WorldLogo";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { adminUrl } from "@/lib/core/division-address.js";

export const metadata = {
  title: "Your password",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  manifest: "/admin.webmanifest",
};
export default async function StaffPassword({ searchParams }) {
  const q = (await searchParams) || {},
    login = adminUrl("/admin/login");
  return (
    <main data-world="group" className="relative grid min-h-screen place-items-center px-5 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>
      <div className="flex w-full max-w-sm flex-col items-center gap-10">
        <WorldLogo shape="stacked" className="h-[120px]" />
        <SetPassword
          code={typeof q.code === "string" ? q.code : ""}
          first={q.first === "1"}
          signIn={login}
          again={login}
        />
      </div>
    </main>
  );
}
