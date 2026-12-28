"use client";
import { useMemo, useState } from "react";
import { naira } from "@/lib/format";
import { EmptyState } from "@/components/ui/core";
import { SearchInput } from "@/components/ui/forms";
import { Tabs } from "@/components/ui/nav";
import { Item, Items } from "@/components/ui/rows";
import { Button } from "@/components/ui/core";

const digits = (s) => s.replace(/\D/g, "");
const SHOW = 60;

/** Every customer by name, with what they owe. */
export default function CustomersView({ rows, seesMoney, feedbackWaiting }) {
  const [q, setQ] = useState(""),
    [who, setWho] = useState("all"),
    [n, setN] = useState(SHOW);
  const owing = useMemo(() => rows.filter((r) => r.owes > 0).sort((a, b) => b.owes - a.owes), [rows]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase(),
      num = digits(t);
    return (who === "owes" ? owing : rows).filter(
      (r) =>
        !t ||
        `${r.name} ${r.organisation} ${r.email}`.toLowerCase().includes(t) ||
        (num.length >= 4 && digits(r.phone).includes(num))
    );
  }, [rows, owing, who, q]);
  return (
    <div className="space-y-3.5">
      <Items label="Feedback">
        <Item
          href="/admin/customers/feedback"
          icon="star"
          title="Feedback"
          sub="What customers say"
          status={feedbackWaiting ? `${feedbackWaiting} waiting` : null}
          statusTone="warning"
        />
      </Items>
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Name, phone or business"
        className="search-pill lg:max-w-md"
      />
      {seesMoney && (
        <Tabs
          tabs={[
            { id: "all", label: "Everyone" },
            { id: "owes", label: "Owes us", badge: owing.length },
          ]}
          value={who}
          onChange={setWho}
        />
      )}
      {shown.length ? (
        <>
          <Items label="Customers">
            {shown.slice(0, n).map((c) => (
              <Item
                key={c.id}
                href={`/admin/customers/${encodeURIComponent(c.id)}`}
                icon="user"
                title={c.name}
                sub={[c.organisation, c.jobs === 1 ? "1 job" : `${c.jobs} jobs`].filter(Boolean).join(", ")}
                value={seesMoney && c.ordered > 0 ? naira(c.owes) : null}
                status={!c.ordered ? "New" : !seesMoney ? null : c.owes > 0 ? "Owes" : "Paid up"}
                statusTone={!c.ordered ? "info" : c.owes > 0 ? "warning" : "success"}
              />
            ))}
          </Items>
          {shown.length > n && (
            <Button size="sm" variant="ghost" onClick={() => setN(n + SHOW)}>
              Show more
            </Button>
          )}
        </>
      ) : (
        <EmptyState icon="users" title={rows.length ? "Nobody here" : "No customers yet"}>
          {q
            ? "Try part of the name or the phone number."
            : rows.length
              ? "No customer owes us money."
              : "Customers show here after their first job."}
        </EmptyState>
      )}
    </div>
  );
}
