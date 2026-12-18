"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Field, TextInput, Textarea, Select, DatePicker } from "@/components/ui/forms";
import { useAct } from "./useAct";

const SOURCES = [
  ["walk-in", "Walk-in"],
  ["phone", "Phone call"],
  ["whatsapp", "WhatsApp"],
  ["website", "Website call-back"],
  ["referral", "Referral"],
  ["other", "Other"],
].map(([value, label]) => ({ value, label }));

/** `lead` pre-fills the form from a website call-back request; creating the request closes it. */
export default function NewRequestForm({ divisions, services, lead = null }) {
  const { busy, run, router } = useAct();
  const [s, setS] = useState({
    division: (lead && divisions.some((d) => d.slug === lead.division) ? lead.division : divisions[0]?.slug) || "",
    serviceSlug: "",
    source: lead ? "website" : "walk-in",
    name: lead?.name || "",
    phone: lead?.phone || "",
    email: "",
    organisation: "",
    city: "",
    deadline: "",
    notes: lead?.need || "",
  });
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  const svc = services.find((x) => x.slug === s.serviceSlug);
  async function save() {
    const r = await run(
      () =>
        post("/api/admin/requests/new", {
          division: s.division,
          serviceSlug: s.serviceSlug || null,
          serviceTitle: svc?.title || null,
          source: s.source,
          contact: { name: s.name, phone: s.phone, email: s.email, organisation: s.organisation || null },
          city: s.city || null,
          deadline: s.deadline || null,
          notes: s.notes,
          leadId: lead?.id || null,
        }),
      "Request created."
    );
    if (r?.id) router.push(`/admin/requests/${r.id}`);
  }
  return (
    <div className="max-w-2xl space-y-5 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Division" required>
          {(p) => (
            <Select
              {...p}
              value={s.division}
              onChange={(v) => {
                set("division", v);
                set("serviceSlug", "");
              }}
              ariaLabel="Division"
              options={divisions.map((d) => ({ value: d.slug, label: d.name }))}
            />
          )}
        </Field>
        <Field label="Service (optional)">
          {(p) => (
            <Select
              {...p}
              value={s.serviceSlug}
              onChange={(v) => set("serviceSlug", v)}
              ariaLabel="Service"
              searchable
              placeholder="Not sure / other"
              options={[
                { value: "", label: "Not sure / other" },
                ...services.filter((x) => x.division === s.division).map((x) => ({ value: x.slug, label: x.title })),
              ]}
            />
          )}
        </Field>
      </div>
      <Field label="How did they reach us?">
        {(p) => (
          <Select {...p} value={s.source} onChange={(v) => set("source", v)} options={SOURCES} ariaLabel="Source" />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer name" required>
          {(p) => <TextInput {...p} value={s.name} onChange={(e) => set("name", e.target.value)} />}
        </Field>
        <Field label="Phone / WhatsApp" required>
          {(p) => <TextInput {...p} type="tel" value={s.phone} onChange={(e) => set("phone", e.target.value)} />}
        </Field>
        <Field label="Email" hint="Optional. With an email they get a tracking link.">
          {(p) => <TextInput {...p} type="email" value={s.email} onChange={(e) => set("email", e.target.value)} />}
        </Field>
        <Field label="Organisation">
          {(p) => <TextInput {...p} value={s.organisation} onChange={(e) => set("organisation", e.target.value)} />}
        </Field>
        <Field label="City / delivery location">
          {(p) => <TextInput {...p} value={s.city} onChange={(e) => set("city", e.target.value)} />}
        </Field>
        <Field label="Needed by">
          {(p) => <DatePicker {...p} value={s.deadline} onChange={(v) => set("deadline", v)} />}
        </Field>
      </div>
      <Field label="What do they need?" required>
        {(p) => (
          <Textarea
            {...p}
            rows={5}
            placeholder="Quantity, size, material, deadline, anything agreed so far…"
            value={s.notes}
            onChange={(e) => set("notes", e.target.value)}
          />
        )}
      </Field>
      <Button
        loading={busy}
        icon="arrow"
        onClick={save}
        disabled={s.name.trim().length < 2 || s.phone.replace(/\D/g, "").length < 7 || s.notes.trim().length < 2}
      >
        Create request
      </Button>
    </div>
  );
}
