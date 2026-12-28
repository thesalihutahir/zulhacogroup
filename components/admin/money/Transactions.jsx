"use client";
import { useMemo, useState } from "react";
import PageHead from "@/components/shell/PageHead";
import { EmptyState } from "@/components/ui/core";
import { PaperMenu } from "@/components/docs/PaperButtons";
import { SearchInput } from "@/components/ui/forms";
import { Tabs } from "@/components/ui/nav";
import { Head, Item, Items } from "@/components/ui/rows";
import { findRows } from "@/lib/core/money-view.js";

const KINDS = [
  { id: "", label: "All" },
  { id: "in", label: "Money in" },
  { id: "out", label: "Money out" },
  { id: "move", label: "Between accounts" },
];

export default function Transactions({ days, more, canPost }) {
  const [q, setQ] = useState(""),
    [kind, setKind] = useState("");
  const shown = useMemo(
    () => days.map((d) => ({ ...d, rows: findRows(d.rows, { kind, q }) })).filter((d) => d.rows.length),
    [days, kind, q]
  );
  const asked = new URLSearchParams({ kind, q });
  return (
    <div>
      <PageHead
        title="Transactions"
        back="/admin/money"
        action={
          days.length > 0 && (
            <PaperMenu
              href={`/api/papers/list/transactions?${asked}`}
              csv={`/api/admin/transactions?${asked}`}
              title="Transactions"
              variant="soft"
              className="!bg-card shadow-sm"
            />
          )
        }
      />
      <div className="max-w-3xl">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Name, amount or reference"
          className="search-pill mb-3 lg:max-w-md"
        />
        <Tabs
          tabs={KINDS}
          value={kind}
          onChange={setKind}
          className="-mx-4 !max-w-[100vw] px-4 sm:mx-0 sm:!max-w-full sm:px-0"
        />
        {shown.map((d) => (
          <section key={d.day}>
            <Head title={d.day} />
            <Items label={d.day}>
              {d.rows.map((r) => (
                <Item
                  key={r.id}
                  icon={r.icon}
                  title={r.name}
                  sub={r.ref ? `${r.account}, ${r.ref}` : r.account}
                  value={r.text}
                  status={r.status}
                  statusTone={r.tone}
                />
              ))}
            </Items>
          </section>
        ))}
        {!shown.length && (
          <div className="mt-3">
            <EmptyState icon="list" title={days.length ? "Nothing found" : "No money in or out yet"}>
              {days.length ? "Try another name, amount or reference." : "Every payment in and out shows here."}
            </EmptyState>
          </div>
        )}
        {(more || canPost) && (
          <Items label="More" className="mt-6">
            <Item
              href="/admin/finance/ledger"
              icon="folder"
              title="Full ledger"
              sub={more ? "Older entries, and both sides of each one" : "Both sides of every entry, for the accountant"}
            />
          </Items>
        )}
      </div>
    </div>
  );
}
