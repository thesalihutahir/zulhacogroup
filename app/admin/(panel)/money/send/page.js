import Link from "@/components/ui/Link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadSend } from "@/lib/transfers-page";
import SendForm from "@/components/admin/money/SendForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Send money" };

/** Send money from the Paystack balance (approved 27 Dec 2026). Another person approves it before any money
 *  moves; the CEO and the CFO confirm their own instead. */
export default async function Send({ searchParams }) {
  const d = await loadSend(await requireStaff(), String((await searchParams)?.again || ""));
  if (!d) redirect("/admin?denied=1");
  return (
    <SendForm {...d}>
      {!d.ready && (
        <p className="mb-3 max-w-2xl rounded-card bg-warning-bg p-4 text-warning-fg">
          Paystack is not set up to send money yet. You can prepare a transfer, but it cannot be sent.{" "}
          {d.canSetUp && (
            <Link href="/admin/money/send/setup" className="font-semibold underline">
              See how to set it up
            </Link>
          )}
        </p>
      )}
    </SendForm>
  );
}
