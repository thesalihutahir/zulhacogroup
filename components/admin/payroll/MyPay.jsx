"use client";
import { naira } from "@/lib/format";
import { csvEscape } from "@/lib/core/payroll.js";
import { payTotals, payslipStatus } from "@/lib/core/my-pay.js";
import { Button } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";

const k = (m) => m / 100;
/** My pay, inside My Profile: what was paid this year, then each payslip. Only this person sees it here. */
export default function MyPay({ slips, name }) {
  const exportCsv = () => {
    const rows = [
      ["Pay run", "Status", "Paid on", "Gross (NGN)", "Deductions (NGN)", "Net (NGN)"],
      ...slips.map((s) => [
        s.label,
        s.status === "paid" ? "Paid" : "Approved",
        s.paidOn || "",
        k(s.gross).toFixed(2),
        k(s.deductions).toFixed(2),
        k(s.net).toFixed(2),
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.map(csvEscape).join(",")).join("\n")], { type: "text/csv" }),
      a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `my-pay-${name.replace(/\s+/g, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const t = payTotals(slips);
  return (
    <>
      <div className="mb-3 mt-6 flex items-center justify-between gap-3 px-1">
        <h2 className="!text-[19px] !font-bold !tracking-[-0.025em]">My pay</h2>
        {slips.length > 0 && (
          <Button variant="ghost" size="sm" icon="download" onClick={exportCsv}>
            Export
          </Button>
        )}
      </div>
      {slips.length ? (
        <Items label="My payslips">
          <Item icon="wallet" title="Paid this year" sub={`${naira(k(t.total))} in total`} value={naira(k(t.ytd))} />
          {slips.map((s) => (
            <Item
              key={s.id}
              href={`/admin/pay/${s.id}`}
              icon="receipt"
              title={s.label}
              sub={`${naira(k(s.gross))} less ${naira(k(s.deductions))}`}
              value={naira(k(s.net))}
              status={payslipStatus(s).text}
              statusTone={payslipStatus(s).tone}
            />
          ))}
        </Items>
      ) : (
        <p className="rounded-card bg-card p-[18px] text-muted shadow-sm">
          Your payslips show here once a pay run that includes you is approved.
        </p>
      )}
    </>
  );
}
