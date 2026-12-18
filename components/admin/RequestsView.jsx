"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { REQUEST_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { fmtDate } from "@/lib/format";
import { Badge, DataTable, EmptyState } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Modal } from "@/components/ui/overlay";
import { Field, TextInput, SearchInput, Select } from "@/components/ui/forms";
import { Button } from "@/components/ui/core";
import { useAct } from "./useAct";
import Board from "./Board";

const SOURCE = {
  "walk-in": "Walk-in",
  phone: "Phone",
  whatsapp: "WhatsApp",
  website: "Website call-back",
  referral: "Referral",
  other: "Other",
};

export default function RequestsView({ rows, divisions, initial = {} }) {
  const { busy, run } = useAct();
  const [q, setQ] = useState(""),
    [source, setSource] = useState(initial.source || ""),
    [status, setStatus] = useState(initial.status || ""),
    [division, setDivision] = useState(initial.division || ""),
    [view, setView] = useState("list");
  const [mv, setMv] = useState(null),
    [note, setNote] = useState("");
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!source || (source === "assisted" ? r.source !== "online" : r.source === source)) &&
          (!status || r.status === status) &&
          (!division || r.division === division) &&
          (!q || `${r.ref} ${r.name} ${r.phone} ${r.serviceTitle}`.toLowerCase().includes(q.toLowerCase()))
      ),
    [rows, q, status, division, source]
  );
  const cols = Object.entries(REQUEST_STATUS).map(([id, label]) => ({ id, label }));
  const wait = (r) =>
    r.waiting === null ? (
      "–"
    ) : (
      <Badge tone={r.waiting >= r.target ? "danger" : r.waiting >= r.warn ? "warning" : "success"}>
        {r.waiting} min
      </Badge>
    );
  const columns = [
    {
      key: "ref",
      label: "Request",
      render: (r) => (
        <Link href={`/admin/requests/${r.id}`} className="underline">
          {r.ref}
        </Link>
      ),
    },
    {
      key: "name",
      label: "Customer",
      render: (r) => (
        <span>
          {r.name}
          {r.source && r.source !== "online" && (
            <Badge tone="info" className="ml-2 capitalize">
              {SOURCE[r.source] || r.source}
            </Badge>
          )}
          <span className="block text-xs text-muted">{r.phone}</span>
        </span>
      ),
    },
    {
      key: "divisionLabel",
      label: "Division",
      render: (r) => (
        <span>
          {r.divisionLabel}
          <span className="block text-xs text-muted">{r.serviceTitle}</span>
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <Badge tone={statusTone("request", r.status)} dot>
          {REQUEST_STATUS[r.status]}
        </Badge>
      ),
    },
    { key: "assignedName", label: "Assigned", render: (r) => r.assignedName || "–" },
    { key: "waiting", label: "Waiting", render: wait },
    { key: "createdMs", label: "Received", render: (r) => fmtDate(r.createdMs) },
  ];
  async function confirmMove() {
    if (
      await run(
        () => post(`/api/admin/requests/${mv.item.id}`, { action: "status", status: mv.to, note }),
        "Status updated."
      )
    ) {
      setMv(null);
      setNote("");
    }
  }
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-[1fr_180px_200px_200px]">
        <SearchInput value={q} onChange={setQ} placeholder="Search reference, name, phone…" />
        <Select
          value={source}
          onChange={setSource}
          ariaLabel="Source"
          placeholder="All sources"
          options={[
            { value: "", label: "All sources" },
            { value: "online", label: "Online (customer account)" },
            { value: "assisted", label: "Recorded by staff" },
            ...Object.entries(SOURCE).map(([value, label]) => ({ value, label })),
          ]}
        />
        <Select
          value={status}
          onChange={setStatus}
          ariaLabel="Status"
          placeholder="All statuses"
          options={[{ value: "", label: "All statuses" }, ...cols.map((c) => ({ value: c.id, label: c.label }))]}
        />
        <Select
          value={division}
          onChange={setDivision}
          ariaLabel="Division"
          placeholder="All divisions"
          options={[
            { value: "", label: "All divisions" },
            ...divisions.map((d) => ({ value: d.slug, label: d.name })),
            { value: "group", label: "General" },
          ]}
        />
      </div>
      <Tabs
        tabs={[
          { id: "list", label: "List" },
          { id: "board", label: "Board" },
        ]}
        value={view}
        onChange={setView}
      />
      {view === "list" ? (
        <DataTable
          columns={columns}
          rows={shown}
          empty={
            <EmptyState icon="list" title="No requests match">
              Try clearing a filter.
            </EmptyState>
          }
        />
      ) : (
        <Board
          columns={cols}
          items={shown.map((r) => ({
            id: r.id,
            col: r.status,
            title: r.ref,
            subtitle: `${r.name} · ${r.divisionLabel}`,
            href: `/admin/requests/${r.id}`,
            badge:
              r.status === "new" && r.waiting !== null
                ? {
                    tone: r.waiting >= r.target ? "danger" : r.waiting >= r.warn ? "warning" : "success",
                    text: `${r.waiting} min waiting`,
                  }
                : null,
          }))}
          onMove={(item, to) => {
            setMv({ item, to });
            setNote("");
          }}
        />
      )}
      <Modal
        open={!!mv}
        onClose={() => setMv(null)}
        title="Change status"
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
              <strong className="font-normal">{REQUEST_STATUS[mv.to]}</strong>?
            </p>
            <Field label="Note (optional)">
              {(p) => <TextInput {...p} value={note} onChange={(e) => setNote(e.target.value)} />}
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
