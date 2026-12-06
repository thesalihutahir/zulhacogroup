"use client";
import Link from "next/link";
import { useState } from "react";
import { Tabs } from "@/components/ui/nav";
import { Badge, EmptyState, Icon } from "@/components/ui/core";

export default function AccountDashboard({ rows }) {
  const [tab, setTab] = useState("open");
  const shown = rows.filter((r) => tab === "all" || r.state === tab);
  const tabs = [{ id: "open", label: "Open", badge: rows.filter((r) => r.state === "open").length || null }, { id: "done", label: "Completed" }, { id: "all", label: "All" }];
  return (
    <div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-6" />
      {shown.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((r) => (
            <li key={r.id} data-world={r.division} className="group flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line transition hover:shadow-md">
              <div className="flex items-start justify-between gap-3"><div><span className="mb-2 block h-1 w-8 rounded-full bg-primary" /><p className="text-lg">{r.ref}</p><p className="text-sm text-muted">{r.divisionLabel}{r.serviceTitle ? ` · ${r.serviceTitle}` : ""}</p></div><Badge tone={r.tone} dot>{r.status}</Badge></div>
              <p className="text-sm text-muted">Submitted {r.date}</p>
              <div className="mt-auto flex flex-wrap gap-3 text-sm"><Link href={`/track/${r.ref}`} className="inline-flex items-center gap-1.5 text-link no-underline">View details <Icon name="arrow" size={15} className="transition-transform group-hover:translate-x-1" /></Link>
                {r.state === "done" && <Link href={`/request-quote?reorder=${r.ref}`} className="inline-flex items-center gap-1.5 text-link no-underline">Order again <Icon name="arrow" size={15} /></Link>}</div>
            </li>))}
        </ul>
      ) : <EmptyState icon="box" title="Nothing here yet">{tab === "open" ? "Your open requests will appear here." : "Nothing to show in this view."}</EmptyState>}
    </div>
  );
}
