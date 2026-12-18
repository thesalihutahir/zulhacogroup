"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Button, Badge, Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, RadioGroup, Checkbox } from "@/components/ui/forms";
import { useToast, useDialogs } from "@/components/ui/feedback";

const blank = { id: null, name: "", description: "", scope: "division", capabilities: [] };

export default function RoleBuilder({ roles, modules, myCaps, isSuper, canManage, inUse }) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const [open, setOpen] = useState(false),
    [r, setR] = useState(blank),
    [busy, setBusy] = useState(false);
  const locked = r.builtin || !canManage;
  const caps = new Set(r.capabilities);
  const may = (c) => isSuper || (!c.restricted && myCaps.includes(c.key));
  const toggle = (k) =>
    setR({ ...r, capabilities: caps.has(k) ? r.capabilities.filter((x) => x !== k) : [...r.capabilities, k] });
  const toggleModule = (m) => {
    const ks = m.caps.filter((c) => may(c) || locked).map((c) => c.key),
      all = ks.every((k) => caps.has(k));
    setR({
      ...r,
      capabilities: all ? r.capabilities.filter((k) => !ks.includes(k)) : [...new Set([...r.capabilities, ...ks])],
    });
  };
  async function save() {
    setBusy(true);
    try {
      await post("/api/admin/roles", {
        id: r.id || undefined,
        name: r.name,
        description: r.description,
        scope: r.scope,
        capabilities: r.capabilities,
      });
      toast.success("Role saved.");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  }
  async function del() {
    if (
      !(await dialogs.confirm({
        title: `Delete “${r.name}”?`,
        message: "This cannot be undone. A role that is still assigned to someone cannot be deleted.",
        confirmLabel: "Delete role",
        danger: true,
      }))
    )
      return;
    try {
      await post("/api/admin/roles", { action: "delete", id: r.id });
      toast.success("Role deleted.");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
  }
  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button
            icon="plus"
            onClick={() => {
              setR(blank);
              setOpen(true);
            }}
          >
            New role
          </Button>
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((x) => (
          <li key={x.id}>
            <button
              type="button"
              onClick={() => {
                setR(x);
                setOpen(true);
              }}
              className="flex h-full w-full flex-col gap-2 rounded-xl2 bg-card p-4 text-left shadow-sm ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-lg">{x.name}</p>
                {x.builtin ? <Icon name="lock" size={16} className="text-muted" /> : <Badge tone="info">Custom</Badge>}
              </div>
              <p className="text-sm text-muted">{x.description || "No description."}</p>
              <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                <Badge>{x.scope === "group" ? "Group-wide" : "Per division"}</Badge>
                <Badge>{x.capabilities.length} permissions</Badge>
                {inUse[x.id] ? <Badge tone="success">{inUse[x.id]} assigned</Badge> : null}
              </div>
            </button>
          </li>
        ))}
      </ul>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={r.id ? (r.builtin ? `${r.name} (built-in)` : `Edit ${r.name}`) : "New role"}
        width="sm:max-w-xl"
        footer={
          locked ? (
            <Button size="sm" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
          ) : (
            <>
              {r.id && (
                <Button variant="danger" size="sm" onClick={del}>
                  Delete
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" loading={busy} onClick={save}>
                Save role
              </Button>
            </>
          )
        }
      >
        <div className="space-y-5">
          {r.builtin && (
            <p className="rounded-xl bg-panel p-3 text-sm text-muted">
              Built-in roles are locked. To change what a role can do, create a custom role.
            </p>
          )}
          <Field label="Role name" required>
            {(p) => (
              <TextInput
                {...p}
                value={r.name}
                disabled={locked || !!r.id}
                onChange={(e) => setR({ ...r, name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Description">
            {(p) => (
              <Textarea
                {...p}
                rows={2}
                value={r.description}
                disabled={locked}
                onChange={(e) => setR({ ...r, description: e.target.value })}
              />
            )}
          </Field>
          <div>
            <p className="field-label">Where does it apply?</p>
            <RadioGroup
              value={r.scope}
              onChange={(v) => !locked && !r.id && setR({ ...r, scope: v })}
              options={[
                {
                  value: "division",
                  label: "Per division",
                  hint: "Applies only to the divisions you choose when assigning it.",
                },
                { value: "group", label: "Group-wide", hint: "Applies across every division." },
              ]}
            />
          </div>
          <div className="space-y-4">
            <p className="field-label !mb-0">Permissions</p>
            {modules.map((m) => {
              const ks = m.caps.filter((c) => may(c) || locked),
                all = ks.length > 0 && ks.every((c) => caps.has(c.key));
              return (
                <div key={m.id} className="rounded-xl2 bg-panel/50 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p>{m.label}</p>
                    {!locked && ks.length > 0 && (
                      <button type="button" className="text-sm text-link underline" onClick={() => toggleModule(m)}>
                        {all ? "Clear" : "Select all"}
                      </button>
                    )}
                  </div>
                  <div className="grid gap-2">
                    {m.caps.map((c) => (
                      <Checkbox
                        key={c.key}
                        checked={caps.has(c.key)}
                        disabled={locked || !may(c)}
                        onChange={() => toggle(c.key)}
                        label={
                          <span>
                            {c.label}
                            {c.restricted && <span className="ml-2 text-xs text-muted">Super Admin only</span>}
                            {!locked && !may(c) && !c.restricted && (
                              <span className="ml-2 text-xs text-muted">You do not hold this</span>
                            )}
                          </span>
                        }
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Drawer>
    </div>
  );
}
