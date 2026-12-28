import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadSettings } from "@/lib/access-page";
import PageHead from "@/components/shell/PageHead";
import PaymentSettings from "@/components/admin/settings/PaymentSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payments and invoices" };

export default async function Page() {
  const v = await loadSettings(await requireStaff(null));
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title="Payments and invoices" />
      <PaymentSettings settings={v.settings} divisions={v.divisions} allow={v.allow} />
    </div>
  );
}
