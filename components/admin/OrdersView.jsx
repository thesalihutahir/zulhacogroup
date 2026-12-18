"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { ORDER_STATUS, ORDER_FLOW } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { naira } from "@/lib/format";
import { Badge, Button, DataTable, EmptyState, Icon, IconButton } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Field, TextInput, SearchInput, Select, Switch } from "@/components/ui/forms";
import { useAct } from "./useAct";
import Board from "./Board";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const pad = (n) => String(n).padStart(2, "0");

function Calendar({ orders }) {
  const now = new Date(),
    [y, setY] = useState(now.getFullYear()),
    [m, setM] = useState(now.getMonth()),
    [day, setDay] = useState(null);
  const lead = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate();
  const go = (d) => {
    const x = new Date(y, m + d, 1);
    setY(x.getFullYear());
    setM(x.getMonth());
  };
  const key = (d) => `${y}-${pad(m + 1)}-${pad(d)}`,
    on = (d) => orders.filter((o) => o.dueDate === key(d));
  const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return (
    <div className="rounded-3xl bg-card p-4 shadow-sm ring-1 ring-line sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <IconButton icon="left" label="Previous month" onClick={() => go(-1)} />
        <p className="text-lg">
          {MONTHS[m]} {y}
        </p>
        <IconButton icon="right" label="Next month" onClick={() => go(1)} />
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }).map((_, i) => (
          <div key={"b" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
          const list = on(d);
          return (
            <button
              key={d}
              type="button"
              disabled={!list.length}
              onClick={() => setDay(d)}
              className={`flex min-h-[56px] flex-col items-center gap-1 rounded-xl p-1 text-sm transition sm:min-h-[84px] sm:items-start sm:p-2 ${list.length ? "bg-panel/70 hover:bg-tint" : ""} ${key(d) === todayKey ? "ring-1 ring-link" : ""}`}
            >
              <span>{d}</span>
              <span className="flex flex-wrap justify-center gap-0.5 sm:justify-start">
                {list.slice(0, 4).map((o) => (
                  <span key={o.id} data-world={o.division} className="h-2 w-2 rounded-full bg-primary" />
                ))}
              </span>
              {list.length > 0 && <span className="hidden text-xs text-muted sm:block">{list.length} due</span>}
            </button>
          );
        })}
      </div>
      <Drawer open={!!day} onClose={() => setDay(null)} title={day ? `Due ${day} ${MONTHS[m]}` : ""}>
        <ul className="space-y-3">
          {(day ? on(day) : []).map((o) => (
            <li key={o.id} data-world={o.division}>
              <Link
                href={`/admin/orders/${o.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-panel/60 p-3 no-underline"
              >
                <span>
                  <span className="block">{o.ref}</span>
                  <span className="text-sm text-muted">
                    {o.name} · {o.divisionLabel}
                  </span>
                </span>
                <Badge tone={statusTone("order", o.status)}>{ORDER_STATUS[o.status]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      </Drawer>
    </div>
  );
}

export default function OrdersView({ rows, divisions, initial = {} }) {
  const { busy, run } = useAct();
  const [q, setQ] = useState(""),
    [division, setDivision] = useState(initial.division || ""),
    [view, setView] = useState("list"),
    [showDone, setShowDone] = useState(false);
  const [mv, setMv] = useState(null),
    [note, setNote] = useState(""),
    [notify, setNotify] = useState(true);
  const present = [...new Set(rows.map((r) => r.division))];
  const boardDiv = division || present[0] || "prints";
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (showDone || !["completed", "cancelled"].includes(r.status)) &&
          (!division || r.division === division) &&
          (!q || `${r.ref} ${r.name}`.toLowerCase().includes(q.toLowerCase()))
      ),
    [rows, q, division, showDone]
  );
  const columns = [
    {
      key: "ref",
      label: "Order",
      render: (r) => (
        <Link href={`/admin/orders/${r.id}`} className="underline">
          {r.ref}
        </Link>
      ),
    },
    { key: "name", label: "Customer" },
    { key: "divisionLabel", label: "Division" },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <Badge tone={statusTone("order", r.status)} dot>
          {ORDER_STATUS[r.status]}
        </Badge>
      ),
    },
    { key: "total", label: "Total", render: (r) => naira(r.total) },
    { key: "paid", label: "Balance", render: (r) => naira(r.total - r.paid) },
    { key: "dueDate", label: "Due", render: (r) => r.dueDate || "–" },
  ];
  const flow = [...(ORDER_FLOW[boardDiv] || ORDER_FLOW.core), "on_hold"];
  const cols = flow.map((id) => ({ id, label: ORDER_STATUS[id] }));
  async function confirmMove() {
    if (
      await run(
        () => post(`/api/admin/orders/${mv.item.id}`, { action: "status", status: mv.to, note, notify }),
        "Status updated."
      )
    ) {
      setMv(null);
      setNote("");
    }
  }
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-[1fr_220px_auto] md:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Search order or customer…" />
        <Select
          value={division}
          onChange={setDivision}
          ariaLabel="Division"
          placeholder="All divisions"
          options={[{ value: "", label: "All divisions" }, ...divisions.map((d) => ({ value: d.slug, label: d.name }))]}
        />
        <Switch checked={showDone} onChange={setShowDone} label="Show completed" />
      </div>
      <Tabs
        tabs={[
          { id: "list", label: "List" },
          { id: "board", label: "Board" },
          { id: "calendar", label: "Calendar" },
        ]}
        value={view}
        onChange={setView}
      />
      {view === "list" && (
        <DataTable columns={columns} rows={shown} empty={<EmptyState icon="box" title="No orders" />} />
      )}
      {view === "board" && (
        <div className="space-y-3">
          {!division && present.length > 1 && (
            <p className="text-sm text-muted">
              Showing {divisions.find((d) => d.slug === boardDiv)?.name}. Choose a division above to switch.
            </p>
          )}
          <Board
            columns={cols}
            items={shown
              .filter((r) => r.division === boardDiv)
              .map((r) => ({
                id: r.id,
                col: r.status,
                title: r.ref,
                subtitle: `${r.name}${r.dueDate ? ` · due ${r.dueDate}` : ""}`,
                href: `/admin/orders/${r.id}`,
                badge: r.total - r.paid > 0 ? { tone: "neutral", text: `Balance ${naira(r.total - r.paid)}` } : null,
              }))}
            onMove={(item, to) => {
              setMv({ item, to });
              setNote("");
              setNotify(true);
            }}
          />
        </div>
      )}
      {view === "calendar" && <Calendar orders={shown} />}
      <Modal
        open={!!mv}
        onClose={() => setMv(null)}
        title="Change order status"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setMv(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} onClick={confirmMove}>
              Move
            </Button>
          </>
        }
      >
        {mv && (
          <div className="space-y-4">
            <p>
              Move <strong className="font-normal">{mv.item.title}</strong> to{" "}
              <strong className="font-normal">{ORDER_STATUS[mv.to]}</strong>?
            </p>
            <Field label="Note for the customer (optional)">
              {(p) => <TextInput {...p} value={note} onChange={(e) => setNote(e.target.value)} />}
            </Field>
            <Switch checked={notify} onChange={setNotify} label="Email the customer" />
          </div>
        )}
      </Modal>
    </div>
  );
}
