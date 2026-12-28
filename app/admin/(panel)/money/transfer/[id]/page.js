import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadTransfer } from "@/lib/transfers-page";
import PageHead from "@/components/shell/PageHead";
import TransferDesk from "@/components/admin/money/TransferDesk";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transfer" };

/** One transfer (approved 27 Dec 2026): a second person (or its sender, if CEO or CFO) confirms it here, then everyone follows it until it lands. */
export default async function Transfer({ params }) {
  const d = await loadTransfer(await requireStaff(), String((await params).id));
  if (!d) redirect("/admin/finance/payments");
  return (
    <div>
      <PageHead title={d.title} sub={d.canApprove ? undefined : d.sub} back="/admin/finance/payments" />
      <TransferDesk t={d} />
    </div>
  );
}
