"use client";
import Link from "@/components/ui/Link";
import { useMemo, useState } from "react";
import { statusTone } from "@/lib/status";
import { naira } from "@/lib/format";
import { Badge, DataTable, EmptyState } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { SearchInput } from "@/components/ui/forms";

const LABEL = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };
export default function InvoicesView({ rows, find = "", start = "all" }) {
  const [tab, setTab] = useState(start),
    [q, setQ] = useState(find);
  const today = new Date().toISOString().slice(0, 10);
  const od = (r) => ["issued", "part_paid"].includes(r.status) && r.dueDate && r.dueDate < today;
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (tab === "all" ||
            (tab === "open"
              ? ["issued", "part_paid"].includes(r.status)
              : tab === "overdue"
                ? od(r)
                : tab === "debtors"
                  ? r.debt
                  : r.status === tab)) &&
          (!q || `${r.number} ${r.ref} ${r.customer}`.toLowerCase().includes(q.toLowerCase()))
      ),
    [rows, tab, q]
  );
  const tabs = [
    { id: "open", label: "Open", badge: rows.filter((r) => ["issued", "part_paid"].includes(r.status)).length || null },
    { id: "overdue", label: "Overdue", badge: rows.filter(od).length || null },
    { id: "debtors", label: "Owed after handover", badge: rows.filter((r) => r.debt).length || null },
    { id: "paid", label: "Paid" },
    { id: "all", label: "All" },
  ];
  return (
    <div className="space-y-5">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <SearchInput value={q} onChange={setQ} placeholder="Search invoice, order or customer…" />
      <DataTable
        rows={shown}
        empty={<EmptyState icon="receipt" title="No invoices here" />}
        columns={[
          {
            key: "number",
            label: "Invoice",
            render: (r) => (
              <Link className="underline" href={`/admin/finance/invoices/${r.id}`}>
                {r.number}
              </Link>
            ),
          },
          { key: "ref", label: "Order" },
          { key: "customer", label: "Customer" },
          { key: "divisionLabel", label: "Division" },
          { key: "total", label: "Total", render: (r) => naira(r.total) },
          { key: "owed", label: "Owed", render: (r) => naira(r.owed) },
          {
            key: "dueDate",
            label: "Due",
            render: (r) => <span className={od(r) ? "text-danger-fg" : ""}>{r.dueDate || "–"}</span>,
          },
          {
            key: "status",
            label: "Status",
            render: (r) => (
              <Badge tone={statusTone("invoice", r.status)} dot>
                {LABEL[r.status]}
              </Badge>
            ),
          },
        ]}
      />
    </div>
  );
}
