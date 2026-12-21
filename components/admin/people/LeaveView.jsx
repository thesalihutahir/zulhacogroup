"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Field, Textarea, Select, DatePicker } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";
import MonthCalendar from "../marketing/MonthCalendar";

const TONE = { pending: "warning", approved: "success", rejected: "danger", cancelled: "neutral" };
const LABEL = { pending: "Awaiting decision", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };

export default function LeaveView({ mine, team, types, balances, canApprove, calendar }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [tab, setTab] = useState(canApprove && team.some((l) => l.status === "pending") ? "team" : "mine"),
    [f, setF] = useState(null);
  const tabs = [
    { id: "mine", label: "My leave" },
    ...(canApprove
      ? [{ id: "team", label: "Team requests", badge: team.filter((l) => l.status === "pending").length || null }]
      : []),
    { id: "calendar", label: "Calendar" },
  ];
  const today = new Date().toISOString().slice(0, 10);
  const decide = async (l, action) => {
    const note = await dialogs.prompt({
      title: action === "approve" ? "Approve this leave?" : "Decline this leave?",
      label: "Note to the staff member (optional)",
      confirmLabel: action === "approve" ? "Approve" : "Decline",
      multiline: true,
    });
    if (note !== null)
      run(
        () => post("/api/admin/leave", { action, id: l.id, note }),
        action === "approve" ? "Leave approved." : "Leave declined."
      );
  };
  const cols = (withName) => [
    ...(withName ? [{ key: "name", label: "Staff" }] : []),
    { key: "typeLabel", label: "Type" },
    { key: "start", label: "Dates", render: (l) => `${l.start} to ${l.end}` },
    { key: "days", label: "Working days" },
    {
      key: "status",
      label: "Status",
      render: (l) => (
        <Badge tone={TONE[l.status]} dot>
          {LABEL[l.status]}
        </Badge>
      ),
    },
    {
      key: "a",
      label: "",
      render: (l) => (
        <span className="flex gap-2">
          {withName && l.status === "pending" && (
            <>
              <Button size="sm" disabled={busy} onClick={() => decide(l, "approve")}>
                Approve
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => decide(l, "reject")}>
                Decline
              </Button>
            </>
          )}
          {!withName && ["pending", "approved"].includes(l.status) && l.end >= today && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => run(() => post("/api/admin/leave", { action: "cancel", id: l.id }), "Leave cancelled.")}
            >
              Cancel
            </Button>
          )}
        </span>
      ),
    },
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={tabs} value={tab} onChange={setTab} className="flex-1" />
        <Button icon="plus" size="sm" onClick={() => setF({ type: types[0]?.id, start: "", end: "", reason: "" })}>
          Request leave
        </Button>
      </div>
      {tab === "mine" && (
        <div className="space-y-5">
          {balances.some((b) => b.left !== null) && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {balances
                .filter((b) => b.left !== null)
                .map((b) => (
                  <div key={b.id} className="rounded-card bg-card p-4 shadow-sm">
                    <p className="text-sm text-muted">{b.label}</p>
                    <p className="text-3xl">
                      {b.left}
                      <span className="text-base text-muted"> of {b.total} days left</span>
                    </p>
                  </div>
                ))}
            </div>
          )}
          <DataTable
            columns={cols(false)}
            rows={mine}
            empty={<EmptyState icon="calendar" title="No leave requests yet" />}
          />
        </div>
      )}
      {tab === "team" && (
        <DataTable
          columns={cols(true)}
          rows={team}
          empty={<EmptyState icon="calendar" title="No requests from your team" />}
        />
      )}
      {tab === "calendar" && <MonthCalendar items={calendar} legend={[{ label: "Approved leave" }]} />}
      <Drawer
        open={!!f}
        onClose={() => setF(null)}
        title="Request leave"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setF(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              disabled={!f?.start || !f?.end}
              onClick={async () => {
                if (await run(() => post("/api/admin/leave", { action: "request", ...f }), "Leave requested."))
                  setF(null);
              }}
            >
              Submit
            </Button>
          </>
        }
      >
        {f && (
          <div className="space-y-4">
            <Field label="Type of leave">
              {(p) => (
                <Select
                  {...p}
                  value={f.type}
                  onChange={(v) => setF({ ...f, type: v })}
                  ariaLabel="Leave type"
                  options={types.map((t) => ({ value: t.id, label: t.label }))}
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From">
                {(p) => (
                  <DatePicker
                    {...p}
                    value={f.start}
                    onChange={(v) => setF({ ...f, start: v, end: f.end && f.end < v ? v : f.end })}
                    min={today}
                  />
                )}
              </Field>
              <Field label="To">
                {(p) => (
                  <DatePicker {...p} value={f.end} onChange={(v) => setF({ ...f, end: v })} min={f.start || today} />
                )}
              </Field>
            </div>
            <Field label="Reason (optional)">
              {(p) => (
                <Textarea {...p} rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
              )}
            </Field>
            <p className="text-sm text-muted">Only working days count. Your manager is notified.</p>
          </div>
        )}
      </Drawer>
    </div>
  );
}
