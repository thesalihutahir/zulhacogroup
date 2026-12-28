import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadTransactions } from "@/lib/money-page";
import Transactions from "@/components/admin/money/Transactions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transactions" };

/** Every payment in and out, by day (approved 27 Dec 2026). */
export default async function Page() {
  const staff = await requireStaff();
  const d = await loadTransactions(staff);
  if (!d) redirect("/admin?denied=1");
  return <Transactions {...d} />;
}
