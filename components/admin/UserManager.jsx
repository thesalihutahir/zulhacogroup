"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Button, Badge, Avatar, Icon, EmptyState } from "@/components/ui/core";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Field, TextInput, Select, MultiSelect, Switch } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

const blank = { name: "", email: "", title: "", assignments: [{ roleId: "", divisions: [] }], active: true };

export default function UserManager({ staff, roles, assignable, divisions, canManage, canSetDirector }) {
  const router = useRouter(),
    toast = useToast();
  const [open, setOpen] = useState(false),
    [edit, setEdit] = useState(null),
    [busy, setBusy] = useState(false),
    [link, setLink] = useState("");
  const roleOpts = roles
    .filter((r) => assignable.includes(r.id))
    .map((r) => ({ value: r.id, label: r.name, hint: r.scope === "division" ? "Per division" : "Group-wide" }));
  const divOpts = [
    ...divisions.map((d) => ({ value: d.slug, label: d.name.replace("Zulhaco ", "") })),
    { value: "*", label: "All divisions" },
  ];
  const byId = Object.fromEntries(roles.map((r) => [r.id, r]));
  const form = edit || blank;
  const set = (patch) => setEdit({ ...form, ...patch });
  const setA = (i, patch) => set({ assignments: form.assignments.map((a, n) => (n === i ? { ...a, ...patch } : a)) });
  const openNew = () => {
    setEdit({ ...blank, assignments: [{ roleId: "", divisions: [] }] });
    setOpen(true);
  };
  const openEdit = (u) => {
    setEdit({
      ...u,
      isExisting: true,
      assignments: u.assignments.length ? u.assignments.map((a) => ({ ...a })) : [{ roleId: "", divisions: [] }],
    });
    setOpen(true);
  };
  async function save() {
    setBusy(true);
    try {
      const body = {
        email: form.email,
        name: form.name,
        title: form.title || "",
        active: form.active,
        ...(canSetDirector ? { director: !!form.director } : {}),
        assignments: form.assignments
          .filter((a) => a.roleId)
          .map((a) => ({ roleId: a.roleId, divisions: byId[a.roleId]?.scope === "division" ? a.divisions : [] })),
      };
      const r = await post("/api/admin/users", body);
      toast.success(form.isExisting ? "Staff member updated." : "Staff member added.");
      setOpen(false);
      router.refresh();
      if (r.resetLink) setLink(r.resetLink);
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button icon="plus" onClick={openNew}>
            Add staff
          </Button>
        </div>
      )}
      {staff.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {staff.map((u) => (
            <li key={u.uid} className="flex min-w-0 items-start gap-4 rounded-row bg-card p-4 shadow-sm">
              <Avatar name={u.name || u.email} src={u.photo} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate">{u.name || u.email}</p>
                  {u.protected && (
                    <Badge tone="info">
                      <Icon name="lock" size={12} /> Protected
                    </Badge>
                  )}
                  {!u.active && <Badge tone="danger">Inactive</Badge>}
                  {u.director && <Badge tone="neutral">Director</Badge>}
                </div>
                <p className="truncate text-sm text-muted">
                  {u.title ? `${u.title} · ` : ""}
                  {u.email}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {u.assignments.map((a, i) => (
                    <Badge key={i} className="max-w-full !whitespace-normal">
                      {byId[a.roleId]?.name || a.roleId}
                      {a.divisions?.length ? ` · ${a.divisions.map((d) => (d === "*" ? "All" : d)).join(", ")}` : ""}
                    </Badge>
                  ))}
                </div>
              </div>
              {canManage && !u.protected && (
                <Button variant="soft" size="sm" onClick={() => openEdit(u)}>
                  Edit
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="users" title="No staff yet">
          Add your first team member to get started.
        </EmptyState>
      )}

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={form.isExisting ? "Edit staff member" : "Add staff member"}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} onClick={save}>
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <Field label="Full name" required>
            {(p) => <TextInput {...p} value={form.name} onChange={(e) => set({ name: e.target.value })} />}
          </Field>
          <Field
            label="Official email"
            required
            hint={form.isExisting ? "The email cannot be changed." : "They will use this to sign in."}
          >
            {(p) => (
              <TextInput
                {...p}
                type="email"
                value={form.email}
                disabled={form.isExisting}
                onChange={(e) => set({ email: e.target.value })}
              />
            )}
          </Field>
          <Field label="Job title" hint="Shown on their profile. It does not change what they can do.">
            {(p) => <TextInput {...p} value={form.title} onChange={(e) => set({ title: e.target.value })} />}
          </Field>
          <div className="space-y-3">
            <p className="field-label !mb-0">Roles (one person can hold several)</p>
            {form.assignments.map((a, i) => (
              <div key={i} className="space-y-2 rounded-row bg-panel/60 p-3">
                <Select
                  value={a.roleId}
                  onChange={(v) => setA(i, { roleId: v, divisions: byId[v]?.scope === "division" ? a.divisions : [] })}
                  options={roleOpts}
                  placeholder="Choose a role"
                  ariaLabel="Role"
                />
                {byId[a.roleId]?.scope === "division" && (
                  <MultiSelect
                    value={a.divisions}
                    onChange={(v) => setA(i, { divisions: v })}
                    options={divOpts}
                    placeholder="Choose divisions"
                    ariaLabel="Divisions"
                  />
                )}
                {form.assignments.length > 1 && (
                  <button
                    type="button"
                    className="text-sm text-danger-fg underline"
                    onClick={() => set({ assignments: form.assignments.filter((_, n) => n !== i) })}
                  >
                    Remove this role
                  </button>
                )}
              </div>
            ))}
            <Button
              variant="soft"
              size="sm"
              icon="plus"
              onClick={() => set({ assignments: [...form.assignments, { roleId: "", divisions: [] }] })}
            >
              Add another role
            </Button>
          </div>
          <Switch
            checked={form.active}
            onChange={(v) => set({ active: v })}
            label={form.active ? "Active: can sign in" : "Inactive: cannot sign in"}
          />
          {canSetDirector && (
            <div className="space-y-1">
              <Switch
                checked={!!form.director}
                onChange={(v) => set({ director: v })}
                label="Company director (sees the registers of members, directors and significant control)"
              />
              <p className="text-sm text-muted">Only the owner account and existing directors can change this.</p>
            </div>
          )}
        </div>
      </Drawer>

      <Modal
        open={!!link}
        onClose={() => setLink("")}
        title="Share this setup link"
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard?.writeText(link);
                toast.success("Link copied.");
              }}
            >
              Copy link
            </Button>
            <Button size="sm" onClick={() => setLink("")}>
              Done
            </Button>
          </>
        }
      >
        <p className="mb-3 text-muted">
          Send this one-time link to the new staff member so they can set a password. Treat it like a password.
        </p>
        <p className="break-all rounded-xl bg-panel p-3 text-sm">{link}</p>
      </Modal>
    </div>
  );
}
