"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { naira } from "@/lib/format";
import { daysUntil } from "@/lib/core/reminders.js";
import { REGISTERS } from "@/lib/core/registers.js";
import { Badge, Button, DataTable, EmptyState, Icon } from "@/components/ui/core";
import { PaperMenu } from "@/components/docs/PaperButtons";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker, FileDropzone } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

/** One company register: a table of entries and a form built from its definition in lib/core/registers.js. */
export default function RegisterView({ kind, entries, today }) {
  const reg = REGISTERS[kind],
    { busy, run } = useAct(),
    dialogs = useDialogs();
  const [ed, setEd] = useState(null),
    [up, setUp] = useState(0),
    [showHistory, setShowHistory] = useState(false);
  const byKey = Object.fromEntries(reg.fields.map((f) => [f.key, f]));
  const blank = () => Object.fromEntries(reg.fields.map((f) => [f.key, f.type === "number" ? "" : ""]));
  const show = (f, v) =>
    v === null || v === undefined || v === ""
      ? ""
      : f.type === "number" && /₦/.test(f.label)
        ? naira(v)
        : f.type === "number"
          ? Number(v).toLocaleString("en-NG")
          : String(v);
  const ended = (e) => ["ceasedOn", "releasedOn"].some((k) => byKey[k] && e[k]);
  const expiry = (e) => {
    if (!reg.expires || !e[reg.expires]) return null;
    const n = daysUntil(e[reg.expires], today);
    return n < 0 ? ["danger", "Ended"] : n <= 60 ? ["warning", `Ends in ${n} day(s)`] : null;
  };
  const save = async () => {
    const entry = Object.fromEntries(
      reg.fields.map((f) => [f.key, f.type === "number" && ed[f.key] !== "" ? Number(ed[f.key]) : ed[f.key]])
    );
    const r = await run(() => post("/api/admin/registers", { action: "save", kind, id: ed.id, entry }), "Saved.");
    if (r?.id && !ed.id) setEd({ ...ed, id: r.id, files: [], history: [] });
    else if (r) setEd(null);
  };
  const upload = async (files) => {
    for (const file of files) {
      try {
        const r = await uploadTo("staff/{uid}", file, setUp);
        const ok = await run(
          () => post("/api/admin/registers", { action: "attach", kind, id: ed.id, path: r.path, name: file.name }),
          "File attached."
        );
        if (ok) setEd((x) => ({ ...x, files: [...(x.files || []), { id: ok.id, name: file.name }] }));
      } catch {}
      setUp(0);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">{reg.intro}</p>
        <div className="flex flex-wrap gap-2">
          {entries.length > 0 && <PaperMenu href={`/api/papers/list/register?id=${kind}`} title={reg.label} />}
          <Button
            icon="plus"
            size="sm"
            onClick={() => {
              setShowHistory(false);
              setEd(blank());
            }}
          >
            Add an entry
          </Button>
        </div>
      </div>
      <DataTable
        rows={entries}
        empty={<EmptyState icon="book" title="Nothing recorded yet" />}
        columns={reg.columns.map((key, i) => ({
          key,
          label: byKey[key].label.replace(/ \(₦\)| \(%\)/, ""),
          render: (e) =>
            i === 0 ? (
              <button
                type="button"
                className="text-left underline"
                onClick={() => {
                  setShowHistory(false);
                  setEd({ ...blank(), ...e });
                }}
              >
                {show(byKey[key], e[key])}
                {ended(e) && <span className="ml-2 inline-block text-xs text-muted">ended</span>}
                {expiry(e) && (
                  <span className="ml-2 inline-block">
                    <Badge tone={expiry(e)[0]} dot>
                      {expiry(e)[1]}
                    </Badge>
                  </span>
                )}
              </button>
            ) : (
              show(byKey[key], e[key])
            ),
        }))}
      />
      <Drawer
        open={!!ed}
        onClose={() => setEd(null)}
        title={ed?.id ? String(ed[reg.title] || reg.label) : `New entry: ${reg.label}`}
        width="sm:max-w-xl"
        footer={
          ed && (
            <>
              {ed.id && !reg.statutory && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    if (
                      (await dialogs.confirm({ title: "Delete this entry?", confirmLabel: "Delete", danger: true })) &&
                      (await run(() => post("/api/admin/registers", { action: "delete", kind, id: ed.id }), "Deleted."))
                    )
                      setEd(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setEd(null)}>
                Cancel
              </Button>
              <Button size="sm" loading={busy} onClick={save}>
                Save
              </Button>
            </>
          )
        }
      >
        {ed && (
          <div className="space-y-4">
            {reg.fields.map((f) => (
              <Field key={f.key} label={f.label} required={f.required}>
                {(p) =>
                  f.type === "textarea" ? (
                    <Textarea
                      {...p}
                      rows={f.rows || 3}
                      value={ed[f.key] || ""}
                      onChange={(e) => setEd({ ...ed, [f.key]: e.target.value })}
                    />
                  ) : f.type === "date" ? (
                    <DatePicker {...p} value={ed[f.key] || ""} onChange={(v) => setEd({ ...ed, [f.key]: v })} />
                  ) : f.type === "select" ? (
                    <Select
                      {...p}
                      value={ed[f.key] || ""}
                      onChange={(v) => setEd({ ...ed, [f.key]: v })}
                      options={f.options}
                      ariaLabel={f.label}
                    />
                  ) : f.type === "number" && /₦/.test(f.label) ? (
                    <MoneyInput {...p} value={ed[f.key]} onChange={(v) => setEd({ ...ed, [f.key]: v })} />
                  ) : (
                    <TextInput
                      {...p}
                      inputMode={f.type === "number" ? "decimal" : undefined}
                      placeholder={f.placeholder}
                      value={ed[f.key] ?? ""}
                      onChange={(e) => setEd({ ...ed, [f.key]: e.target.value })}
                    />
                  )
                }
              </Field>
            ))}
            {reg.statutory && (
              <p className="text-sm text-muted">
                Entries in this register are never deleted. When something ends, fill in the end date.
              </p>
            )}
            {ed.id ? (
              <div className="space-y-2">
                <p className="field-label !mb-0">Supporting documents</p>
                {(ed.files || []).map((f) => (
                  <a
                    key={f.id}
                    className="flex items-center gap-2 text-sm text-link underline"
                    href={`/api/files/${f.id}`}
                  >
                    <Icon name="download" size={16} />
                    {f.name}
                  </a>
                ))}
                <FileDropzone
                  onFiles={upload}
                  label="Drop a file or tap to choose"
                  hint="PDF or photo"
                  disabled={busy}
                />
                {up > 0 && <p className="text-sm text-muted">Uploading {up}%</p>}
              </div>
            ) : (
              <p className="text-sm text-muted">Save first, then you can attach a signed copy or certificate.</p>
            )}
            {ed.history?.length > 0 && (
              <div className="space-y-2">
                <button type="button" className="text-sm text-link underline" onClick={() => setShowHistory((v) => !v)}>
                  {showHistory ? "Hide" : "Show"} earlier versions ({ed.history.length})
                </button>
                {showHistory &&
                  [...ed.history].reverse().map((h, i) => (
                    <div key={i} className="rounded-xl bg-panel p-3 text-sm">
                      <p className="text-muted">
                        Before the change by {h.by} on {new Date(h.at).toLocaleDateString("en-NG")}
                      </p>
                      {reg.fields
                        .filter(
                          (f) => h.before?.[f.key] !== undefined && h.before[f.key] !== "" && h.before[f.key] !== null
                        )
                        .map((f) => (
                          <p key={f.key}>
                            <span className="text-muted">{f.label}:</span> {show(f, h.before[f.key])}
                          </p>
                        ))}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
