"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { Avatar, Badge, Button, EmptyState, Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker, SearchInput } from "@/components/ui/forms";
import { fmtISO } from "@/lib/format";
import { useAct } from "../useAct";

const TYPES = [
  ["full-time", "Full-time"],
  ["part-time", "Part-time"],
  ["contract", "Contract"],
  ["intern", "Intern"],
  ["volunteer", "Volunteer"],
].map(([value, label]) => ({ value, label }));

export default function PeopleView({ people, divisions, canEdit }) {
  const { busy, run } = useAct();
  const [q, setQ] = useState(""),
    [div, setDiv] = useState(""),
    [open, setOpen] = useState(null),
    [f, setF] = useState({});
  const shown = useMemo(
    () =>
      people.filter(
        (p) =>
          (!div || p.divisions.includes(div) || p.divisions.includes("*")) &&
          (!q || `${p.name} ${p.email} ${p.title}`.toLowerCase().includes(q.toLowerCase()))
      ),
    [people, q, div]
  );
  const mgr = Object.fromEntries(people.map((p) => [p.uid, p.name]));
  const start = (p) => {
    setOpen(p);
    setF({
      phone: p.profile.phone || "",
      employmentDate: p.profile.employmentDate || "",
      employmentType: p.profile.employmentType || "full-time",
      managerUid: p.profile.managerUid || "",
      emergencyName: p.profile.emergencyName || "",
      emergencyPhone: p.profile.emergencyPhone || "",
      notes: p.profile.notes || "",
    });
  };
  const save = async () => {
    if (
      await run(
        () =>
          post("/api/admin/people", {
            uid: open.uid,
            profile: { ...f, employmentDate: f.employmentDate || null, managerUid: f.managerUid || null },
          }),
        "Saved."
      )
    )
      setOpen(null);
  };
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-[1fr_240px]">
        <SearchInput value={q} onChange={setQ} placeholder="Search by name, email or title…" />
        <Select
          value={div}
          onChange={setDiv}
          ariaLabel="Division"
          placeholder="All divisions"
          options={[{ value: "", label: "All divisions" }, ...divisions.map((d) => ({ value: d.slug, label: d.name }))]}
        />
      </div>
      {shown.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => (
            <li key={p.uid}>
              <button
                type="button"
                onClick={() => start(p)}
                className="flex w-full items-start gap-4 rounded-3xl bg-card p-4 text-left shadow-sm ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <Avatar name={p.name || p.email} size={46} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate">{p.name || p.email}</span>
                    {!p.active && <Badge tone="danger">Inactive</Badge>}
                    {p.protected && (
                      <Badge tone="info">
                        <Icon name="lock" size={12} /> Protected
                      </Badge>
                    )}
                  </span>
                  <span className="block truncate text-sm text-muted">{p.title || p.roles.join(", ")}</span>
                  <span className="block truncate text-sm text-muted">{p.email}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="users" title="No one found" />
      )}
      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.name || "Staff member"}
        footer={
          canEdit ? (
            <>
              <Button variant="outline" size="sm" onClick={() => setOpen(null)}>
                Cancel
              </Button>
              <Button size="sm" loading={busy} onClick={save}>
                Save
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setOpen(null)}>
              Close
            </Button>
          )
        }
      >
        {open && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar name={open.name || open.email} size={56} />
              <div>
                <p className="text-lg">{open.name}</p>
                <p className="text-sm text-muted">{open.title || "No title set"}</p>
                <p className="text-sm text-muted">{open.email}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {open.roles.map((r) => (
                <Badge key={r}>{r}</Badge>
              ))}
              {open.divisions.map((d) => (
                <Badge key={d} tone="info">
                  {d === "*" ? "All divisions" : d}
                </Badge>
              ))}
            </div>
            {canEdit ? (
              <>
                <Field label="Phone">
                  {(p) => <TextInput {...p} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Employment date">
                    {(p) => (
                      <DatePicker {...p} value={f.employmentDate} onChange={(v) => setF({ ...f, employmentDate: v })} />
                    )}
                  </Field>
                  <Field label="Type">
                    {(p) => (
                      <Select
                        {...p}
                        value={f.employmentType}
                        onChange={(v) => setF({ ...f, employmentType: v })}
                        options={TYPES}
                        ariaLabel="Employment type"
                      />
                    )}
                  </Field>
                </div>
                <Field label="Reports to">
                  {(p) => (
                    <Select
                      {...p}
                      value={f.managerUid}
                      onChange={(v) => setF({ ...f, managerUid: v })}
                      ariaLabel="Manager"
                      placeholder="No one"
                      searchable
                      options={[
                        { value: "", label: "No one" },
                        ...people
                          .filter((x) => x.uid !== open.uid)
                          .map((x) => ({ value: x.uid, label: x.name || x.email })),
                      ]}
                    />
                  )}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Emergency contact">
                    {(p) => (
                      <TextInput
                        {...p}
                        value={f.emergencyName}
                        onChange={(e) => setF({ ...f, emergencyName: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field label="Emergency phone">
                    {(p) => (
                      <TextInput
                        {...p}
                        value={f.emergencyPhone}
                        onChange={(e) => setF({ ...f, emergencyPhone: e.target.value })}
                      />
                    )}
                  </Field>
                </div>
                <Field label="HR notes (private)">
                  {(p) => (
                    <Textarea {...p} rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
                  )}
                </Field>
              </>
            ) : (
              <dl className="divide-y divide-line rounded-2xl bg-panel/50 px-4 text-sm">
                {[
                  ["Phone", open.profile.phone],
                  ["Employed since", open.profile.employmentDate ? fmtISO(open.profile.employmentDate) : ""],
                  ["Type", open.profile.employmentType],
                  ["Reports to", mgr[open.profile.managerUid]],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-3">
                      <dt className="text-muted">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
              </dl>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
