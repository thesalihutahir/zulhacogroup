import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadWhere } from "@/lib/paystack-page";
import { naira } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { Badge } from "@/components/ui/core";
import { Head, Item, Items } from "@/components/ui/rows";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import Refresh from "@/components/admin/money/Refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Where the money is" };

/** Every account and the cash box from our books, and Paystack checked against its own figure (approved 27 Dec 2026). */
export default async function Where() {
  const staff = await requireStaff();
  const d = await loadWhere(staff);
  if (!d) redirect("/admin?denied=1");
  const c = d.compare;
  return (
    <div>
      <PageHead title="Where the money is" sub={`Total ${naira(d.total)}`} back="/admin/money" action={<Refresh />} />
      <div className="max-w-3xl">
        <Items label="Accounts and cash">
          {d.places.map((p) => (
            <Item key={p.id} href={p.href} icon={p.icon} title={p.name} sub={p.note} value={naira(p.amount)} />
          ))}
        </Items>
        {c && (
          <>
            <Head title="Our books and the bank" />
            {c.error ? (
              <p className="rounded-card bg-warning-bg p-4 text-warning-fg">{c.error}</p>
            ) : (
              <div className="rounded-card bg-card px-[18px] py-5 shadow-sm">
                <Lines
                  rows={[
                    ["Paystack says", naira(c.amount)],
                    ["Our books say", naira(c.ours)],
                    ...(c.moving ? [["On its way out", naira(c.moving)]] : []),
                    [
                      "Difference",
                      <Badge key="d" tone={c.diff ? "warning" : "success"} dot>
                        {c.diff ? naira(Math.abs(c.diff)) : "None"}
                      </Badge>,
                    ],
                  ]}
                />
              </div>
            )}
          </>
        )}
        <Hint className="mt-4 px-2">
          {c?.diff
            ? "Paystack may still be working on a payment or a payout. Open Paystack to see what is waiting."
            : "Only Paystack can report its balance by itself today. Moniepoint and Jaiz show what our books say, checked against the bank statement."}
        </Hint>
      </div>
    </div>
  );
}
