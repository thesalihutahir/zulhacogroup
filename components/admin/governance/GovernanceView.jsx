"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { daysUntil, filingState } from "@/lib/core/reminders.js";
import { Badge, Button, DataTable, EmptyState, Icon } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker, FileDropzone } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";
import RegisterView from "./RegisterView";
import { REGISTERS } from "@/lib/core/registers.js";

const STATUTORY = ["members", "directors", "psc", "charges"];

const FKINDS = [
  "Company registration (CAC) filing",
  "Tax return or payment",
  "VAT return",
  "PAYE remittance",
  "Pension remittance",
  "Licence or permit renewal",
  "Other",
].map((v) => ({ value: v, label: v }));
const DKINDS = [
  "Certificate of incorporation",
  "Memorandum and Articles",
  "Tax clearance",
  "Licence or permit",
  "Registration (e.g. SMEDAN)",
  "Insurance",
  "Contract or agreement",
  "Other",
].map((v) => ({ value: v, label: v }));
const RTYPES = [
  { value: "board", label: "Board of directors" },
  { value: "members", label: "Members (shareholders)" },
  { value: "written", label: "Written resolution" },
];
const REC = [
  { value: "none", label: "Does not repeat" },
  { value: "monthly", label: "Every month" },
  { value: "quarterly", label: "Every 3 months" },
  { value: "annual", label: "Every year" },
];
const FTONE = { filed: "success", overdue: "danger", soon: "warning", upcoming: "neutral" },
  FLABEL = { filed: "Filed", overdue: "Overdue", soon: "Due soon", upcoming: "Upcoming" };
const RSTATUS = [
  { value: "draft", label: "Draft" },
  { value: "passed", label: "Passed" },
  { value: "rejected", label: "Not passed" },
];

export default function GovernanceView({ filings, resolutions, docs, canFilings, canRes, registers = {}, today }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const tabs = [
    ...(canFilings
      ? [
          {
            id: "filings",
            label: "Deadlines",
            badge: filings.filter((f) => f.status !== "filed" && daysUntil(f.dueDate, today) <= 30).length || null,
          },
        ]
      : []),
    ...(registers.tax ? [{ id: "tax", label: "Tax" }] : []),
    ...(canRes ? [{ id: "res", label: "Resolutions" }] : []),
    ...(registers.minutes ? [{ id: "minutes", label: "Minutes" }] : []),
    ...(STATUTORY.some((k) => registers[k]) ? [{ id: "registers", label: "Registers" }] : []),
    ...(registers.contracts ? [{ id: "contracts", label: "Contracts and insurance" }] : []),
    ...(canFilings ? [{ id: "docs", label: "Documents and licences" }] : []),
  ];
  const regKinds = STATUTORY.filter((k) => registers[k]);
  const [tab, setTab] = useState(tabs[0]?.id),
    [ff, setFf] = useState(null),
    [fd, setFd] = useState(null),
    [rf, setRf] = useState(null),
    [df, setDf] = useState(null),
    [up, setUp] = useState(0),
    [rk, setRk] = useState(regKinds[0]);
  const rLocked = !!(rf?.id && resolutions.find((r) => r.id === rf.id)?.status !== "draft"); // passed or rejected resolutions cannot change
  const call = (b, m) => run(() => post("/api/admin/governance", b), m);
  const dayLabel = (d) => {
    const n = daysUntil(d, today);
    return n < 0 ? `${-n} day(s) overdue` : n === 0 ? "today" : `in ${n} day(s)`;
  };
  const docState = (d) =>
    !d.expiresOn
      ? null
      : daysUntil(d.expiresOn, today) < 0
        ? ["danger", "Expired"]
        : daysUntil(d.expiresOn, today) <= 60
          ? ["warning", `Expires ${dayLabel(d.expiresOn)}`]
          : ["success", `Valid to ${d.expiresOn}`];
  const upload = async (files) => {
    for (const file of files) {
      try {
        const r = await uploadTo("staff/{uid}", file, setUp);
        if (await call({ action: "doc.attach", id: df.id, path: r.path, name: file.name }, "File attached.")) setUp(0);
      } catch {
        setUp(0);
      }
    }
  };
  return (
    <div className="space-y-5">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {["tax", "minutes", "contracts"].includes(tab) && (
        <RegisterView key={tab} kind={tab} entries={registers[tab] || []} today={today} />
      )}
      {tab === "registers" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Register">
            {regKinds.map((k) => (
              <Button key={k} size="sm" variant={rk === k ? "primary" : "soft"} onClick={() => setRk(k)}>
                {REGISTERS[k].label}
              </Button>
            ))}
          </div>
          {!registers.members && (
            <p className="text-sm text-muted">
              The registers of members, directors and significant control are seen only by the company's directors.
            </p>
          )}
          {rk && <RegisterView key={rk} kind={rk} entries={registers[rk] || []} today={today} />}
        </div>
      )}
      {tab === "filings" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-sm text-muted">
              Add each filing, remittance or renewal with its due date. You are reminded by notification and email 30,
              14, 7 and 1 days before, on the day, and weekly once overdue. Check the actual due dates with your lawyer
              or accountant.
            </p>
            <Button
              icon="plus"
              size="sm"
              onClick={() => setFf({ title: "", kind: FKINDS[0].value, dueDate: "", recurring: "none", notes: "" })}
            >
              Add a deadline
            </Button>
          </div>
          <DataTable
            rows={filings}
            empty={<EmptyState icon="calendar" title="No deadlines yet" />}
            columns={[
              {
                key: "title",
                label: "Deadline",
                render: (f) => (
                  <button type="button" className="text-left underline" onClick={() => setFf({ ...f })}>
                    {f.title}
                    <span className="block text-xs text-muted no-underline">
                      {f.kind}
                      {f.recurring !== "none" ? ` · repeats ${f.recurring}` : ""}
                    </span>
                  </button>
                ),
              },
              {
                key: "dueDate",
                label: "Due",
                render: (f) => (
                  <span>
                    {f.dueDate}
                    {f.status !== "filed" && <span className="block text-xs text-muted">{dayLabel(f.dueDate)}</span>}
                  </span>
                ),
              },
              {
                key: "status",
                label: "Status",
                render: (f) => {
                  const st = filingState(f, today);
                  return (
                    <Badge tone={FTONE[st]} dot>
                      {FLABEL[st]}
                    </Badge>
                  );
                },
              },
              { key: "reference", label: "Reference", render: (f) => f.reference || "" },
              {
                key: "a",
                label: "",
                render: (f) =>
                  f.status !== "filed" && (
                    <Button
                      size="sm"
                      variant="soft"
                      onClick={() => setFd({ id: f.id, title: f.title, filedOn: today, reference: "" })}
                    >
                      Mark filed
                    </Button>
                  ),
              },
            ]}
          />
        </div>
      )}
      {tab === "res" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-sm text-muted">
              A register of decisions taken by the directors or members. Once a resolution is marked passed or not
              passed it is locked. This is a record, not legal advice.
            </p>
            <Button
              icon="plus"
              size="sm"
              onClick={() =>
                setRf({ title: "", type: "board", date: today, text: "", status: "draft", signatories: "", notes: "" })
              }
            >
              New resolution
            </Button>
          </div>
          <DataTable
            rows={resolutions}
            empty={<EmptyState icon="file" title="No resolutions recorded" />}
            columns={[
              { key: "number", label: "No." },
              {
                key: "title",
                label: "Resolution",
                render: (r) => (
                  <button type="button" className="text-left underline" onClick={() => setRf({ ...r })}>
                    {r.title}
                  </button>
                ),
              },
              { key: "type", label: "By", render: (r) => RTYPES.find((t) => t.value === r.type)?.label },
              { key: "date", label: "Date" },
              {
                key: "status",
                label: "Status",
                render: (r) => (
                  <Badge tone={r.status === "passed" ? "success" : r.status === "rejected" ? "danger" : "neutral"} dot>
                    {RSTATUS.find((s) => s.value === r.status)?.label}
                  </Badge>
                ),
              },
            ]}
          />
        </div>
      )}
      {tab === "docs" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-sm text-muted">
              Certificates, licences and agreements, with expiry reminders by notification and email (60, 30, 14 and 7
              days before). Files are private to staff who manage governance.
            </p>
            <Button
              icon="plus"
              size="sm"
              onClick={() =>
                setDf({
                  title: "",
                  kind: DKINDS[0].value,
                  number: "",
                  issuer: "",
                  issuedOn: "",
                  expiresOn: "",
                  notes: "",
                })
              }
            >
              Add a document
            </Button>
          </div>
          {docs.length ? (
            <ul className="grid gap-4 md:grid-cols-2">
              {docs.map((d) => {
                const st = docState(d);
                return (
                  <li key={d.id} className="space-y-2 rounded-card bg-card p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg">{d.title}</p>
                        <p className="text-sm text-muted">
                          {d.kind}
                          {d.number ? ` · ${d.number}` : ""}
                          {d.issuer ? ` · ${d.issuer}` : ""}
                        </p>
                      </div>
                      {st && (
                        <Badge tone={st[0]} dot>
                          {st[1]}
                        </Badge>
                      )}
                    </div>
                    {d.files.length > 0 && (
                      <ul className="space-y-1">
                        {d.files.map((f) => (
                          <li key={f.id}>
                            <a
                              className="inline-flex items-center gap-2 text-link underline"
                              href={`/api/files/${f.id}`}
                            >
                              <Icon name="download" size={16} />
                              {f.name}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                    <Button size="sm" variant="soft" onClick={() => setDf({ ...d })}>
                      Edit
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon="file" title="No documents yet" />
          )}
        </div>
      )}

      <Drawer
        open={!!ff}
        onClose={() => setFf(null)}
        title={ff?.id ? "Edit deadline" : "New deadline"}
        footer={
          ff && (
            <>
              {ff.id && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    if (
                      (await dialogs.confirm({
                        title: "Delete this deadline?",
                        confirmLabel: "Delete",
                        danger: true,
                      })) &&
                      (await call({ action: "filing.delete", id: ff.id }, "Deleted."))
                    )
                      setFf(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setFf(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!ff.title || !ff.dueDate}
                onClick={async () => {
                  if (
                    await call(
                      {
                        action: "filing.save",
                        id: ff.id,
                        filing: {
                          title: ff.title,
                          kind: ff.kind,
                          dueDate: ff.dueDate,
                          recurring: ff.recurring || "none",
                          notes: ff.notes || "",
                        },
                      },
                      "Saved."
                    )
                  )
                    setFf(null);
                }}
              >
                Save
              </Button>
            </>
          )
        }
      >
        {ff && (
          <div className="space-y-4">
            <Field label="What is it?" required>
              {(p) => <TextInput {...p} value={ff.title} onChange={(e) => setFf({ ...ff, title: e.target.value })} />}
            </Field>
            <Field label="Type">
              {(p) => (
                <Select
                  {...p}
                  value={ff.kind}
                  onChange={(v) => setFf({ ...ff, kind: v })}
                  options={FKINDS}
                  ariaLabel="Type"
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Due date" required>
                {(p) => <DatePicker {...p} value={ff.dueDate} onChange={(v) => setFf({ ...ff, dueDate: v })} />}
              </Field>
              <Field label="Repeats">
                {(p) => (
                  <Select
                    {...p}
                    value={ff.recurring || "none"}
                    onChange={(v) => setFf({ ...ff, recurring: v })}
                    options={REC}
                    ariaLabel="Repeats"
                  />
                )}
              </Field>
            </div>
            <Field label="Notes">
              {(p) => (
                <Textarea
                  {...p}
                  rows={3}
                  value={ff.notes || ""}
                  onChange={(e) => setFf({ ...ff, notes: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!fd}
        onClose={() => setFd(null)}
        title={fd ? `Filed: ${fd.title}` : ""}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setFd(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (await call({ action: "filing.filed", id: fd.id, filedOn: fd.filedOn, reference: fd.reference }))
                  setFd(null);
              }}
            >
              Mark as filed
            </Button>
          </>
        }
      >
        {fd && (
          <div className="space-y-4">
            <Field label="Filed on">
              {(p) => <DatePicker {...p} value={fd.filedOn} onChange={(v) => setFd({ ...fd, filedOn: v })} />}
            </Field>
            <Field label="Reference or receipt number (optional)">
              {(p) => (
                <TextInput {...p} value={fd.reference} onChange={(e) => setFd({ ...fd, reference: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!rf}
        onClose={() => setRf(null)}
        title={rf?.number ? `${rf.number}` : "New resolution"}
        width="sm:max-w-xl"
        footer={
          rf &&
          (rLocked ? (
            <Button variant="outline" size="sm" onClick={() => setRf(null)}>
              Close
            </Button>
          ) : (
            <>
              {rf.id && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    if (
                      (await dialogs.confirm({ title: "Delete this draft?", confirmLabel: "Delete", danger: true })) &&
                      (await call({ action: "resolution.delete", id: rf.id }, "Deleted."))
                    )
                      setRf(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setRf(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!rf.title || !rf.text}
                onClick={async () => {
                  if (
                    rf.status !== "draft" &&
                    !(await dialogs.confirm({
                      title: `Record as ${rf.status === "passed" ? "passed" : "not passed"}?`,
                      message: "It is locked after this and cannot be edited.",
                      confirmLabel: "Record",
                    }))
                  )
                    return;
                  if (
                    await call(
                      {
                        action: "resolution.save",
                        id: rf.id,
                        res: {
                          title: rf.title,
                          type: rf.type,
                          date: rf.date,
                          text: rf.text,
                          status: rf.status,
                          signatories: rf.signatories || "",
                          notes: rf.notes || "",
                        },
                      },
                      "Resolution saved."
                    )
                  )
                    setRf(null);
                }}
              >
                Save
              </Button>
            </>
          ))
        }
      >
        {rf && (
          <div className="space-y-4">
            {rLocked && <p className="rounded-xl bg-info-bg p-3 text-sm text-info-fg">This resolution is locked.</p>}
            <Field label="Title" required>
              {(p) => (
                <TextInput
                  {...p}
                  disabled={rLocked}
                  value={rf.title}
                  onChange={(e) => setRf({ ...rf, title: e.target.value })}
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Passed by">
                {(p) => (
                  <Select
                    {...p}
                    disabled={rLocked}
                    value={rf.type}
                    onChange={(v) => setRf({ ...rf, type: v })}
                    options={RTYPES}
                    ariaLabel="Type"
                  />
                )}
              </Field>
              <Field label="Date">
                {(p) => (
                  <DatePicker {...p} disabled={rLocked} value={rf.date} onChange={(v) => setRf({ ...rf, date: v })} />
                )}
              </Field>
            </div>
            <Field label="Resolution text" required>
              {(p) => (
                <Textarea
                  {...p}
                  disabled={rLocked}
                  rows={8}
                  value={rf.text}
                  onChange={(e) => setRf({ ...rf, text: e.target.value })}
                />
              )}
            </Field>
            <Field label="Signed or voted by">
              {(p) => (
                <TextInput
                  {...p}
                  disabled={rLocked}
                  value={rf.signatories || ""}
                  onChange={(e) => setRf({ ...rf, signatories: e.target.value })}
                />
              )}
            </Field>
            {!rLocked && (
              <Field label="Outcome" hint="Choose Passed or Not passed only when the decision is final.">
                {(p) => (
                  <Select
                    {...p}
                    value={rf.status}
                    onChange={(v) => setRf({ ...rf, status: v })}
                    options={RSTATUS}
                    ariaLabel="Outcome"
                  />
                )}
              </Field>
            )}
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!df}
        onClose={() => setDf(null)}
        title={df?.id ? "Edit document" : "New document"}
        footer={
          df && (
            <>
              {df.id && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    if (
                      (await dialogs.confirm({
                        title: "Delete this record?",
                        message: "Attached files stay in storage but are no longer listed.",
                        confirmLabel: "Delete",
                        danger: true,
                      })) &&
                      (await call({ action: "doc.delete", id: df.id }, "Deleted."))
                    )
                      setDf(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setDf(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!df.title}
                onClick={async () => {
                  const r = await run(
                    () =>
                      post("/api/admin/governance", {
                        action: "doc.save",
                        id: df.id,
                        doc: {
                          title: df.title,
                          kind: df.kind,
                          number: df.number || "",
                          issuer: df.issuer || "",
                          issuedOn: df.issuedOn || "",
                          expiresOn: df.expiresOn || "",
                          notes: df.notes || "",
                        },
                      }),
                    "Saved."
                  );
                  if (r?.id && !df.id) setDf({ ...df, id: r.id, files: [] });
                  else if (r) setDf(null);
                }}
              >
                Save
              </Button>
            </>
          )
        }
      >
        {df && (
          <div className="space-y-4">
            <Field label="Title" required>
              {(p) => <TextInput {...p} value={df.title} onChange={(e) => setDf({ ...df, title: e.target.value })} />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type">
                {(p) => (
                  <Select
                    {...p}
                    value={df.kind}
                    onChange={(v) => setDf({ ...df, kind: v })}
                    options={DKINDS}
                    ariaLabel="Type"
                  />
                )}
              </Field>
              <Field label="Number">
                {(p) => (
                  <TextInput
                    {...p}
                    value={df.number || ""}
                    onChange={(e) => setDf({ ...df, number: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Issued by">
                {(p) => (
                  <TextInput
                    {...p}
                    value={df.issuer || ""}
                    onChange={(e) => setDf({ ...df, issuer: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Issued on">
                {(p) => <DatePicker {...p} value={df.issuedOn || ""} onChange={(v) => setDf({ ...df, issuedOn: v })} />}
              </Field>
            </div>
            <Field label="Expires on" hint="Leave empty if it does not expire.">
              {(p) => <DatePicker {...p} value={df.expiresOn || ""} onChange={(v) => setDf({ ...df, expiresOn: v })} />}
            </Field>
            <Field label="Notes">
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  value={df.notes || ""}
                  onChange={(e) => setDf({ ...df, notes: e.target.value })}
                />
              )}
            </Field>
            {df.id ? (
              <div className="space-y-2">
                <p className="field-label !mb-0">Files</p>
                {(df.files || []).map((f) => (
                  <p key={f.id} className="text-sm">
                    {f.name}
                  </p>
                ))}
                <FileDropzone
                  onFiles={upload}
                  label="Drop a file or tap to choose"
                  hint="PDF or image"
                  disabled={busy}
                />
                {up > 0 && <p className="text-sm text-muted">Uploading {up}%</p>}
              </div>
            ) : (
              <p className="text-sm text-muted">Save first, then you can attach files.</p>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
