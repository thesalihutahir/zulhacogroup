import AdminLogin from "@/components/admin/AdminLogin";
import ThemeToggle from "@/components/theme/ThemeToggle";
import WorldLogo from "@/components/shell/WorldLogo";

export const metadata = {
  title: "Staff sign in",
  robots: { index: false, follow: false },
  manifest: "/admin.webmanifest",
};
export default function Login() {
  return (
    <main data-world="group" className="relative grid min-h-screen place-items-center px-5 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>
      <div className="flex w-full max-w-sm flex-col items-center gap-10">
        <WorldLogo shape="stacked" className="h-[120px]" />
        <AdminLogin />
      </div>
    </main>
  );
}
