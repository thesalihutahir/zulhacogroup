"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { SCHEMAS } from "@/lib/schema";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput, Textarea, Select, DatePicker, Switch, FileDropzone } from "@/components/ui/forms";
import { useToast, useDialogs } from "@/components/ui/feedback";
import { useAct } from "./useAct";

export default function ContentForm({ type, id, initial, canPublish, divisions }) {
  const schema = SCHEMAS[type],
    toast = useToast(),
    dialogs = useDialogs();
  const { busy, run, router } = useAct();
  const [v, setV] = useState(() => ({
    ...Object.fromEntries(
      schema.fields.map((f) => [f.key, f.type === "checkbox" ? false : f.type === "images" ? [] : ""])
    ),
    ...initial,
    date: initial?.date ? new Date(initial.date).toISOString().slice(0, 10) : "",
  }));
  const [up, setUp] = useState(0);
  const set = (k, x) => setV((p) => ({ ...p, [k]: x }));
  async function addImages(f, files) {
    for (const file of files) {
      if (!/^image\/(png|jpeg|webp|avif)$/.test(file.type) || file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name}: use PNG, JPG or WebP under 10 MB.`);
        continue;
      }
      try {
        const r = await uploadTo(`public/${type}`, file, setUp);
        setV((p) => ({ ...p, [f.key]: [...(p[f.key] || []), r.url].slice(0, f.max || 12) }));
        setUp(0);
      } catch {
        toast.error("Upload failed. Make sure you are signed in, then try again.");
      }
    }
  }
  async function save() {
    const r = await run(
      () => post(`/api/admin/content/${type}`, { id: id === "new" ? undefined : id, data: v }),
      "Saved."
    );
    if (r?.publishedForced) toast.info("Saved as a draft. Your role cannot publish.");
    if (r && id === "new") router.replace(`/admin/content/${type}/${r.id}`);
  }
  async function del() {
    if (
      !(await dialogs.confirm({
        title: "Delete this item?",
        message: "This cannot be undone.",
        confirmLabel: "Delete",
        danger: true,
      }))
    )
      return;
    if (await run(() => post(`/api/admin/content/${type}`, { action: "delete", id }), "Deleted."))
      router.replace(`/admin/content/${type}`);
  }
  const divOpts = [
    ...divisions.map((d) => ({ value: d.slug, label: d.name })),
    { value: "group", label: "Group (general)" },
  ];
  return (
    <div className="max-w-2xl space-y-5 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line sm:p-8">
      {schema.fields.map((f) =>
        f.type === "checkbox" ? (
          <div key={f.key}>
            <Switch checked={!!v[f.key]} disabled={!canPublish} onChange={(x) => set(f.key, x)} label={f.label} />
            {!canPublish && <p className="mt-1 text-sm text-muted">Your role saves drafts only.</p>}
          </div>
        ) : f.type === "images" ? (
          <div key={f.key} className="space-y-3">
            <p className="field-label !mb-0">{f.label}</p>
            {(v[f.key] || []).length > 0 && (
              <div className="flex flex-wrap gap-3">
                {v[f.key].map((u) => (
                  <div key={u} className="relative">
                    <img src={u} alt="" className="h-24 w-24 rounded-2xl object-cover ring-1 ring-line" />
                    <button
                      type="button"
                      aria-label="Remove image"
                      onClick={() =>
                        set(
                          f.key,
                          v[f.key].filter((x) => x !== u)
                        )
                      }
                      className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-fg text-page"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {(v[f.key] || []).length < (f.max || 12) && (
              <FileDropzone
                accept="image/png,image/jpeg,image/webp"
                multiple={(f.max || 12) > 1}
                onFiles={(files) => addImages(f, files)}
                label="Drop images or tap to choose"
                hint="PNG, JPG, WebP or SVG, up to 10 MB"
              />
            )}
            {up > 0 && <p className="text-sm text-muted">Uploading {up}%</p>}
          </div>
        ) : (
          <Field key={f.key} label={f.label} required={f.required}>
            {(p) =>
              f.type === "textarea" ? (
                <Textarea
                  {...p}
                  rows={f.rows || 3}
                  value={v[f.key] || ""}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              ) : f.type === "division" ? (
                <Select
                  {...p}
                  value={v[f.key] || ""}
                  onChange={(x) => set(f.key, x)}
                  options={divOpts}
                  placeholder="Choose a division"
                  ariaLabel="Division"
                />
              ) : f.type === "date" ? (
                <DatePicker {...p} value={v[f.key] || ""} onChange={(x) => set(f.key, x)} />
              ) : (
                <TextInput
                  {...p}
                  inputMode={f.type === "number" ? "numeric" : undefined}
                  value={v[f.key] ?? ""}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              )
            }
          </Field>
        )
      )}
      <div className="flex flex-wrap gap-3 pt-2">
        <Button loading={busy} onClick={save}>
          Save
        </Button>
        {id !== "new" && canPublish && (
          <Button variant="danger" disabled={busy} onClick={del}>
            Delete
          </Button>
        )}
      </div>
    </div>
  );
}
