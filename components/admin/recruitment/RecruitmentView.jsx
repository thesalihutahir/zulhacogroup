"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { APP_STAGES, JOB_TYPES } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { Badge, Button, DataTable, EmptyState, Icon } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker, Switch } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";
import Board from "../Board";

const cols = Object.entries(APP_STAGES).map(([id, label]) => ({ id, label }));
const blank = (division) => ({
  title: "",
  division,
  type: "Full-time",
  location: "Kaduna",
  summary: "",
  description: "",
  requirements: "",
  closingDate: "",
  published: false,
});

export default function RecruitmentView({ jobs, apps, divisions }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [tab, setTab] = useState("apps"),
    [jobF, setJobF] = useState("all"),
    [job, setJob] = useState(null),
    [app, setApp] = useState(null),
    [note, setNote] = useState("");
  const dn = Object.fromEntries(divisions.map((d) => [d.slug, d.name]));
  const shown = useMemo(() => apps.filter((a) => jobF === "all" || a.jobId === jobF), [apps, jobF]);
  const call = (b, m) => run(() => post("/api/admin/recruitment", b), m);
  const saveJob = async () => {
    const j = job;
    if (
      await call(
        {
          action: "job.save",
          id: j.id,
          job: {
            title: j.title,
            division: j.division,
            type: j.type,
            location: j.location || "",
            summary: j.summary || "",
            description: j.description || "",
            requirements: j.requirements || "",
            closingDate: j.closingDate || null,
            published: !!j.published,
          },
        },
        "Job saved."
      )
    )
      setJob(null);
  };
  const cur = app && apps.find((a) => a.id === app.id);
  const jobOpts = [
    { value: "all", label: "All positions" },
    { value: "general", label: "General applications" },
    ...jobs.map((j) => ({ value: j.id, label: j.title })),
  ];
  return (
    <div className="space-y-5">
      <Tabs
        tabs={[
          { id: "apps", label: "Applications", badge: apps.filter((a) => a.stage === "new").length || null },
          { id: "jobs", label: "Jobs" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "apps" && (
        <div className="space-y-4">
          <div className="max-w-xs">
            <Select value={jobF} onChange={setJobF} options={jobOpts} ariaLabel="Position" />
          </div>
          {shown.length ? (
            <Board
              columns={cols}
              items={shown.map((a) => ({
                id: a.id,
                col: a.stage,
                title: a.name,
                subtitle: a.jobTitle,
                href: "#",
                badge: a.stage === "new" ? { tone: "info", text: "New" } : null,
                app: a,
              }))}
              onMove={(it, to) => call({ action: "app.stage", id: it.id, stage: to }, "Stage updated.")}
              cardClick={(it) => setApp(it.app)}
            />
          ) : (
            <EmptyState icon="users" title="No applications yet" />
          )}
        </div>
      )}
      {tab === "jobs" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button icon="plus" size="sm" onClick={() => setJob(blank(divisions[0]?.slug || "group"))}>
              New job
            </Button>
          </div>
          <DataTable
            columns={[
              {
                key: "title",
                label: "Position",
                render: (j) => (
                  <button
                    type="button"
                    className="text-left underline"
                    onClick={() => setJob({ ...j, closingDate: j.closingDate || "" })}
                  >
                    {j.title}
                  </button>
                ),
              },
              { key: "division", label: "Division", render: (j) => dn[j.division] || "Group" },
              { key: "type", label: "Type" },
              { key: "closingDate", label: "Closes", render: (j) => j.closingDate || "Open" },
              { key: "apps", label: "Applicants", render: (j) => apps.filter((a) => a.jobId === j.id).length },
              {
                key: "published",
                label: "Status",
                render: (j) => (
                  <Badge tone={j.published ? "success" : "warning"} dot>
                    {j.published ? "Published" : "Draft"}
                  </Badge>
                ),
              },
            ]}
            rows={jobs}
            empty={
              <EmptyState icon="briefcase" title="No jobs yet">
                Create a position to show it on the careers page.
              </EmptyState>
            }
          />
        </div>
      )}

      <Drawer
        open={!!job}
        onClose={() => setJob(null)}
        title={job?.id ? "Edit job" : "New job"}
        width="sm:max-w-xl"
        footer={
          <>
            {job?.id && (
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  if (
                    await dialogs.confirm({
                      title: "Delete this job?",
                      message: "Applications already received are kept.",
                      confirmLabel: "Delete",
                      danger: true,
                    })
                  ) {
                    if (await call({ action: "job.delete", id: job.id }, "Job deleted.")) setJob(null);
                  }
                }}
              >
                Delete
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setJob(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} disabled={!job?.title} onClick={saveJob}>
              Save
            </Button>
          </>
        }
      >
        {job && (
          <div className="space-y-4">
            <Field label="Title" required>
              {(p) => (
                <TextInput {...p} value={job.title} onChange={(e) => setJob({ ...job, title: e.target.value })} />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Division">
                {(p) => (
                  <Select
                    {...p}
                    value={job.division}
                    onChange={(v) => setJob({ ...job, division: v })}
                    ariaLabel="Division"
                    options={[
                      ...divisions.map((d) => ({ value: d.slug, label: d.name })),
                      { value: "group", label: "Group" },
                    ]}
                  />
                )}
              </Field>
              <Field label="Type">
                {(p) => (
                  <Select
                    {...p}
                    value={job.type}
                    onChange={(v) => setJob({ ...job, type: v })}
                    ariaLabel="Type"
                    options={JOB_TYPES.map((t) => ({ value: t, label: t }))}
                  />
                )}
              </Field>
              <Field label="Location">
                {(p) => (
                  <TextInput
                    {...p}
                    value={job.location || ""}
                    onChange={(e) => setJob({ ...job, location: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Closing date">
                {(p) => (
                  <DatePicker
                    {...p}
                    value={job.closingDate || ""}
                    onChange={(v) => setJob({ ...job, closingDate: v })}
                  />
                )}
              </Field>
            </div>
            <Field label="One-line summary">
              {(p) => (
                <TextInput
                  {...p}
                  value={job.summary || ""}
                  onChange={(e) => setJob({ ...job, summary: e.target.value })}
                />
              )}
            </Field>
            <Field label="About the role">
              {(p) => (
                <Textarea
                  {...p}
                  rows={6}
                  value={job.description || ""}
                  onChange={(e) => setJob({ ...job, description: e.target.value })}
                />
              )}
            </Field>
            <Field label="What we are looking for">
              {(p) => (
                <Textarea
                  {...p}
                  rows={5}
                  value={job.requirements || ""}
                  onChange={(e) => setJob({ ...job, requirements: e.target.value })}
                />
              )}
            </Field>
            <Switch
              checked={!!job.published}
              onChange={(v) => setJob({ ...job, published: v })}
              label={job.published ? "Published on the careers page" : "Draft (not visible)"}
            />
          </div>
        )}
      </Drawer>
      <Drawer open={!!cur} onClose={() => setApp(null)} title={cur?.name || ""} width="sm:max-w-lg">
        {cur && (
          <div className="space-y-5">
            <div>
              <p className="text-muted">{cur.jobTitle}</p>
              <p className="text-sm text-muted">Applied {fmtDate(cur.createdMs)}</p>
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              <a className="inline-flex items-center gap-1.5 text-link" href={`mailto:${cur.email}`}>
                <Icon name="mail" size={16} />
                {cur.email}
              </a>
              <a className="inline-flex items-center gap-1.5 text-link" href={`tel:${cur.phone}`}>
                <Icon name="phone" size={16} />
                {cur.phone}
              </a>
            </div>
            <Field label="Stage">
              {(p) => (
                <Select
                  {...p}
                  value={cur.stage}
                  onChange={(v) => call({ action: "app.stage", id: cur.id, stage: v }, "Stage updated.")}
                  options={cols.map((c) => ({ value: c.id, label: c.label }))}
                  ariaLabel="Stage"
                />
              )}
            </Field>
            {cur.cover && (
              <div>
                <p className="field-label">Cover note</p>
                <p className="whitespace-pre-wrap rounded-2xl bg-panel/60 p-3">{cur.cover}</p>
              </div>
            )}
            <div>
              <p className="field-label">CV</p>
              {cur.files.length ? (
                <ul className="space-y-1">
                  {cur.files.map((f) => (
                    <li key={f.id}>
                      {f.status === "clean" ? (
                        <a className="inline-flex items-center gap-2 text-link underline" href={`/api/files/${f.id}`}>
                          <Icon name="download" size={16} />
                          {f.name}
                        </a>
                      ) : (
                        <span className="text-muted">
                          {f.name} · {f.status === "pending" ? "being scanned" : f.status}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No CV attached.</p>
              )}
            </div>
            <div className="space-y-3">
              <p className="field-label !mb-0">Notes</p>
              {(cur.notes || []).map((n, i) => (
                <div key={i} className="rounded-2xl bg-panel/60 p-3 text-sm">
                  <p className="whitespace-pre-wrap">{n.text}</p>
                  <p className="mt-1 text-xs text-muted">
                    {n.by} · {fmtDate(n.at)}
                  </p>
                </div>
              ))}
              <Textarea
                aria-label="New note"
                rows={2}
                placeholder="Add a private note…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button
                size="sm"
                variant="soft"
                disabled={busy || !note.trim()}
                onClick={async () => {
                  if (await call({ action: "app.note", id: cur.id, note }, "Note added.")) setNote("");
                }}
              >
                Add note
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                if (
                  await dialogs.confirm({
                    title: "Delete this application?",
                    message: "This removes the applicant’s details. This cannot be undone.",
                    confirmLabel: "Delete",
                    danger: true,
                  })
                ) {
                  if (await call({ action: "app.delete", id: cur.id }, "Application deleted.")) setApp(null);
                }
              }}
            >
              Delete application
            </Button>
          </div>
        )}
      </Drawer>
    </div>
  );
}
