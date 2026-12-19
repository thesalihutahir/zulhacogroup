"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { Badge, Button, EmptyState, Icon } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker, Checkbox, SearchInput } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "./useAct";
import Board from "./Board";

const COLS = [
  { id: "todo", label: "To do" },
  { id: "doing", label: "In progress" },
  { id: "done", label: "Done" },
];
const PRI = { low: "Low", normal: "Normal", high: "High" };
const today = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const uid = () => Math.random().toString(36).slice(2, 10);
const blank = (division) => ({
  title: "",
  description: "",
  division,
  assignedTo: "",
  dueDate: "",
  priority: "normal",
  checklist: [],
  related: null,
});

export default function TasksView({ tasks, staff, divisions, me, canAssign, assignDivisions, canViewAll, initialRef }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [tab, setTab] = useState("mine"),
    [view, setView] = useState("board"),
    [q, setQ] = useState("");
  const [open, setOpen] = useState(null); // task being viewed/edited, or {new:true,...}
  const mine = tasks.filter((t) => t.assignedTo === me),
    list = (tab === "mine" ? mine : tasks).filter(
      (t) => !q || `${t.title} ${t.assignedName || ""}`.toLowerCase().includes(q.toLowerCase())
    );
  const overdue = (t) => t.status !== "done" && t.dueDate && t.dueDate < today();
  const prog = (t) => (t.checklist?.length ? `${t.checklist.filter((c) => c.done).length}/${t.checklist.length}` : "");
  const items = list.map((t) => ({
    id: t.id,
    col: t.status,
    title: t.title,
    subtitle: `${t.assignedName || "Unassigned"}${t.dueDate ? ` · due ${t.dueDate}` : ""}${prog(t) ? ` · ${prog(t)}` : ""}`,
    href: "#",
    badge: overdue(t)
      ? { tone: "danger", text: "Overdue" }
      : t.priority === "high"
        ? { tone: "warning", text: "High priority" }
        : null,
    task: t,
  }));
  const divOpts = divisions
    .filter((d) => assignDivisions === null || assignDivisions.includes(d.slug))
    .map((d) => ({ value: d.slug, label: d.name }));
  const form = open || {};
  // Only people who take tasks in the task's division (executives without a working role are never on this list).
  const takes = (s) =>
    s.divs === null || (form.division === "group" ? s.divs.length > 0 : s.divs.includes(form.division));
  const staffOpts = [
    { value: "", label: "Unassigned" },
    ...staff.filter((s) => takes(s) || s.uid === form.assignedTo).map((s) => ({ value: s.uid, label: s.name })),
  ];
  const set = (patch) => setOpen({ ...open, ...patch });
  const editable = canAssign && (open?.new || canAssignFor(open));
  function canAssignFor(t) {
    return t && (assignDivisions === null || assignDivisions.includes(t.division));
  }

  async function save() {
    const t = {
      title: form.title,
      description: form.description || "",
      division: form.division,
      assignedTo: form.assignedTo || null,
      dueDate: form.dueDate || null,
      priority: form.priority,
      checklist: form.checklist || [],
      related: form.related || null,
    };
    if (
      await run(
        () =>
          post("/api/admin/tasks", {
            action: open.new ? "create" : "update",
            id: open.id,
            prevAssignee: open.prevAssignee,
            task: t,
          }),
        "Task saved."
      )
    )
      setOpen(null);
  }
  const progress = (t, patch) =>
    run(() => post("/api/admin/tasks", { action: "progress", id: t.id, ...patch }), "Updated.");
  async function remove() {
    if (
      (await dialogs.confirm({
        title: "Delete this task?",
        message: "This cannot be undone.",
        confirmLabel: "Delete",
        danger: true,
      })) &&
      (await run(() => post("/api/admin/tasks", { action: "delete", id: open.id }), "Task deleted."))
    )
      setOpen(null);
  }
  const tabs = [
    { id: "mine", label: "My tasks", badge: mine.filter((t) => t.status !== "done").length || null },
    ...(canViewAll ? [{ id: "all", label: "All tasks" }] : []),
  ];
  const startNew = () => setOpen({ new: true, ...blank(divOpts[0]?.value || "group"), related: initialRef || null });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={tabs} value={tab} onChange={setTab} className="flex-1" />
        {canAssign && (
          <Button icon="plus" size="sm" onClick={startNew}>
            New task
          </Button>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Search tasks…" />
        <Tabs
          tabs={[
            { id: "board", label: "Board" },
            { id: "list", label: "List" },
          ]}
          value={view}
          onChange={setView}
        />
      </div>
      {!list.length ? (
        <EmptyState icon="task" title="No tasks here">
          {tab === "mine" ? "Tasks assigned to you will appear here." : "Nothing matches."}
        </EmptyState>
      ) : view === "board" ? (
        <Board
          columns={COLS}
          items={items}
          onMove={(it, to) => progress(it.task, { status: to })}
          cardClick={(it) => setOpen({ ...it.task, prevAssignee: it.task.assignedTo })}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => setOpen({ ...t, prevAssignee: t.assignedTo })}
                className="flex w-full items-start justify-between gap-3 rounded-card bg-card p-4 text-left shadow-sm transition hover:shadow-md"
              >
                <span className="min-w-0">
                  <span className="block truncate">{t.title}</span>
                  <span className="block text-sm text-muted">
                    {t.assignedName || "Unassigned"}
                    {t.dueDate ? ` · due ${t.dueDate}` : ""}
                    {prog(t) ? ` · ${prog(t)}` : ""}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {overdue(t) && <Badge tone="danger">Overdue</Badge>}
                  <Badge tone={t.status === "done" ? "success" : t.status === "doing" ? "primary" : "neutral"}>
                    {COLS.find((c) => c.id === t.status)?.label}
                  </Badge>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.new ? "New task" : "Task"}
        width="sm:max-w-lg"
        footer={
          open &&
          (editable ? (
            <>
              {!open.new && (
                <Button variant="danger" size="sm" onClick={remove}>
                  Delete
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setOpen(null)}>
                Cancel
              </Button>
              <Button size="sm" loading={busy} disabled={(form.title || "").trim().length < 2} onClick={save}>
                Save
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setOpen(null)}>
              Close
            </Button>
          ))
        }
      >
        {open && (
          <div className="space-y-5">
            {editable ? (
              <>
                <Field label="Title" required>
                  {(p) => (
                    <TextInput {...p} value={form.title || ""} onChange={(e) => set({ title: e.target.value })} />
                  )}
                </Field>
                <Field label="Details">
                  {(p) => (
                    <Textarea
                      {...p}
                      rows={3}
                      value={form.description || ""}
                      onChange={(e) => set({ description: e.target.value })}
                    />
                  )}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Division">
                    {(p) => (
                      <Select
                        {...p}
                        value={form.division}
                        onChange={(v) => set({ division: v })}
                        options={divOpts}
                        ariaLabel="Division"
                      />
                    )}
                  </Field>
                  <Field label="Assigned to">
                    {(p) => (
                      <Select
                        {...p}
                        value={form.assignedTo || ""}
                        onChange={(v) => set({ assignedTo: v })}
                        options={staffOpts}
                        ariaLabel="Assignee"
                        searchable
                      />
                    )}
                  </Field>
                  <Field label="Due date">
                    {(p) => <DatePicker {...p} value={form.dueDate || ""} onChange={(v) => set({ dueDate: v })} />}
                  </Field>
                  <Field label="Priority">
                    {(p) => (
                      <Select
                        {...p}
                        value={form.priority}
                        onChange={(v) => set({ priority: v })}
                        ariaLabel="Priority"
                        options={Object.entries(PRI).map(([value, label]) => ({ value, label }))}
                      />
                    )}
                  </Field>
                </div>
                {form.related && (
                  <p className="rounded-xl bg-panel/60 p-3 text-sm text-muted">
                    Linked to {form.related.type} {form.related.ref}
                  </p>
                )}
                <div className="space-y-2">
                  <p className="field-label !mb-0">Checklist</p>
                  {(form.checklist || []).map((c, i) => (
                    <div key={c.id} className="flex items-center gap-2">
                      <Checkbox
                        checked={c.done}
                        onChange={(v) =>
                          set({ checklist: form.checklist.map((x, n) => (n === i ? { ...x, done: v } : x)) })
                        }
                      />
                      <TextInput
                        aria-label="Checklist item"
                        value={c.text}
                        onChange={(e) =>
                          set({
                            checklist: form.checklist.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)),
                          })
                        }
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Remove"
                        onClick={() => set({ checklist: form.checklist.filter((_, n) => n !== i) })}
                      >
                        <Icon name="close" size={16} />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="soft"
                    size="sm"
                    icon="plus"
                    onClick={() =>
                      set({ checklist: [...(form.checklist || []), { id: uid(), text: "", done: false }] })
                    }
                  >
                    Add item
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h3 className="mb-1 text-xl">{form.title}</h3>
                  <p className="text-muted">{form.description || "No details."}</p>
                  <p className="mt-2 text-sm text-muted">
                    {form.assignedName || "Unassigned"}
                    {form.dueDate ? ` · due ${form.dueDate}` : ""} · {PRI[form.priority]} priority
                  </p>
                </div>
                <Field label="Status">
                  {(p) => (
                    <Select
                      {...p}
                      value={form.status}
                      onChange={(v) => {
                        set({ status: v });
                        progress(form, { status: v });
                      }}
                      options={COLS.map((c) => ({ value: c.id, label: c.label }))}
                      ariaLabel="Status"
                    />
                  )}
                </Field>
                {(form.checklist || []).length > 0 && (
                  <div className="space-y-2">
                    <p className="field-label !mb-0">Checklist</p>
                    {form.checklist.map((c, i) => (
                      <Checkbox
                        key={c.id}
                        checked={c.done}
                        label={c.text}
                        onChange={(v) => {
                          const next = form.checklist.map((x, n) => (n === i ? { ...x, done: v } : x));
                          set({ checklist: next });
                          progress(form, { checklist: next });
                        }}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
