"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { PAID_FROM } from "@/lib/core/spend.js";
import { Button, EmptyState } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Item, Items } from "@/components/ui/rows";
import { Field, Select, SearchInput } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import { useAct } from "../useAct";

const TABS = [
  ["", "All"],
  ["pending", "Waiting"],
  ["approved", "To pay"],
  ["mine", "Mine"],
];
const inTab = (r, t) => !t || (t === "mine" ? r.mine : r.state === t);

/** Every expense, newest first. A row opens its details, the bill and what this person may do with it. */
export default function ExpensesView({ rows }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [tab, setTab] = useState(""),
    [q, setQ] = useState(""),
    [id, setId] = useState(null),
    [from, setFrom] = useState("transfer");
  const shown = useMemo(
    () => rows.filter((r) => inTab(r, tab) && (!q || `${r.title} ${r.sub}`.toLowerCase().includes(q.toLowerCase()))),
    [rows, tab, q]
  );
  const tabs = TABS.map(([k, label]) => ({
    id: k,
    label,
    badge: ["pending", "approved"].includes(k) ? rows.filter((r) => r.state === k).length || null : null,
  }));
  const open = rows.find((r) => r.id === id);
  const act = async (action, extra, msg) => {
    const r = await run(() => post("/api/admin/expenses", { action, id, ...extra }), msg);
    play(r ? "success" : "error", { voice: "admin" });
    if (r) setId(null);
  };
  const refuse = async () => {
    const note = await dialogs.prompt({ title: "Refuse this expense?", label: "Why", confirmLabel: "Refuse" });
    if (note) act("reject", { note }, "Refused.");
  };
  return (
    <div className="max-w-3xl">
      <SearchInput value={q} onChange={setQ} placeholder="Search expenses" className="search-pill mb-3 lg:max-w-md" />
      <Tabs
        tabs={tabs}
        value={tab}
        onChange={setTab}
        className="-mx-4 !max-w-[100vw] px-4 sm:mx-0 sm:!max-w-full sm:px-0"
      />
      <div className="mt-3">
        {shown.length ? (
          <Items label="Expenses">
            {shown.map((r) => (
              <Item
                key={r.id}
                icon={r.icon}
                title={r.title}
                sub={r.sub}
                value={naira(r.amount)}
                status={r.status}
                statusTone={r.tone}
                onClick={() => setId(r.id)}
              />
            ))}
          </Items>
        ) : (
          <EmptyState icon="receipt" title={rows.length ? "Nothing here" : "No expenses yet"}>
            {rows.length ? "Try another name or filter." : "Add one each time money is spent."}
          </EmptyState>
        )}
      </div>
      <Drawer
        open={!!open}
        onClose={() => setId(null)}
        title={open?.title}
        footer={
          open?.canApprove ? (
            <>
              <Button className="flex-1" variant="outline" disabled={busy} onClick={refuse}>
                Refuse
              </Button>
              <Button className="flex-1" loading={busy} onClick={() => act("approve", {}, "Approved.")}>
                Approve
              </Button>
            </>
          ) : open?.canPay ? (
            <Button className="flex-1" loading={busy} onClick={() => act("paid", { method: from }, "Marked as paid.")}>
              Mark as paid
            </Button>
          ) : open?.canWithdraw ? (
            <Button
              className="flex-1"
              variant="outline"
              loading={busy}
              onClick={() => act("delete", {}, "Taken back.")}
            >
              Take it back
            </Button>
          ) : null
        }
      >
        {open && (
          <div className="space-y-5">
            <p className="text-[1.75rem] font-bold tabular-nums tracking-[-0.03em]">{naira(open.amount)}</p>
            <Lines rows={open.lines} />
            {open.bill && (
              <Button href={`/api/files/${open.bill.id}`} variant="soft" icon="file" className="w-full">
                See the bill
              </Button>
            )}
            {open.needs && <Hint icon="shield">{open.needs}</Hint>}
            {open.canPay && (
              <div className="soft-fields">
                <Field label="Paid from">
                  {(f) => (
                    <Select
                      id={f.id}
                      value={from}
                      onChange={setFrom}
                      ariaLabel="Paid from"
                      options={PAID_FROM.filter((p) => p.value)}
                    />
                  )}
                </Field>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
