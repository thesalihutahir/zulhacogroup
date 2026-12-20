"use client";
import Link from "next/link";
import { naira } from "@/lib/format";
import { csvEscape } from "@/lib/core/payroll.js";
import { payTotals, payslipStatus } from "@/lib/core/my-pay.js";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";

const k = (m) => m / 100;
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
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Paid this year (net)", t.ytd],
          ["Paid in total (net)", t.total],
          ["Payslips", null, t.count],
        ].map(([l, v, n]) => (
          <div key={l} className="rounded-card bg-card p-5 shadow-sm">
            <p className="text-sm text-muted">{l}</p>
            <p className="text-3xl">{v === null ? n : naira(k(v))}</p>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        {slips.length > 0 && (
          <Button variant="outline" size="sm" icon="download" onClick={exportCsv}>
            Export as CSV
          </Button>
        )}
      </div>
      <DataTable
        rows={slips}
        empty={
          <EmptyState icon="wallet" title="No payslips yet">
            Your payslips appear here once a pay run that includes you is approved.
          </EmptyState>
        }
        columns={[
          {
            key: "label",
            label: "Pay run",
            render: (s) => (
              <Link href={`/admin/pay/${s.id}`} className="underline">
                {s.label}
              </Link>
            ),
          },
          { key: "gross", label: "Gross", render: (s) => naira(k(s.gross)) },
          { key: "deductions", label: "Deductions", render: (s) => naira(k(s.deductions)) },
          { key: "net", label: "Net pay", render: (s) => naira(k(s.net)) },
          {
            key: "status",
            label: "Status",
            render: (s) => (
              <Badge tone={payslipStatus(s).tone} dot>
                {payslipStatus(s).text}
              </Badge>
            ),
          },
        ]}
      />
    </div>
  );
}
