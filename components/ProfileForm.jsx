"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Field, TextInput, Switch } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

export default function ProfileForm({ initial }) {
  const toast = useToast();
  const [p, setP] = useState({
    name: initial.name || "",
    phone: initial.phone || "",
    organisation: initial.organisation || "",
    city: initial.city || "",
    addresses: initial.addresses || [],
    prefs: { emailUpdates: initial.prefs?.emailUpdates !== false, marketing: initial.prefs?.marketing === true },
  });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const setAddr = (i, patch) =>
    set(
      "addresses",
      p.addresses.map((a, n) => (n === i ? { ...a, ...patch } : a))
    );
  async function save() {
    setBusy(true);
    try {
      await post("/api/account/profile", { ...p, addresses: p.addresses.filter((a) => a.address.trim()) });
      toast.success("Profile saved.");
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      <div className="space-y-5 rounded-card bg-card p-[18px] shadow-sm">
        <h2 className="!text-[19px] !font-bold !tracking-[-0.025em]">Your details</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name">
            {(x) => (
              <TextInput {...x} value={p.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />
            )}
          </Field>
          <Field label="Phone / WhatsApp">
            {(x) => (
              <TextInput
                {...x}
                type="tel"
                value={p.phone}
                onChange={(e) => set("phone", e.target.value)}
                autoComplete="tel"
              />
            )}
          </Field>
          <Field label="Organisation">
            {(x) => <TextInput {...x} value={p.organisation} onChange={(e) => set("organisation", e.target.value)} />}
          </Field>
          <Field label="City">
            {(x) => <TextInput {...x} value={p.city} onChange={(e) => set("city", e.target.value)} />}
          </Field>
        </div>
      </div>
      <div className="space-y-4 rounded-card bg-card p-[18px] shadow-sm">
        <h2 className="!text-[19px] !font-bold !tracking-[-0.025em]">Saved addresses</h2>
        {p.addresses.map((a, i) => (
          <div key={i} className="grid gap-3 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[140px_1fr_auto]">
            <TextInput
              aria-label="Label"
              placeholder="Label (e.g. Office)"
              value={a.label}
              onChange={(e) => setAddr(i, { label: e.target.value })}
            />
            <TextInput
              aria-label="Address"
              placeholder="Address"
              value={a.address}
              onChange={(e) => setAddr(i, { address: e.target.value })}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                set(
                  "addresses",
                  p.addresses.filter((_, n) => n !== i)
                )
              }
            >
              Remove
            </Button>
          </div>
        ))}
        {p.addresses.length < 5 && (
          <Button
            variant="soft"
            size="sm"
            icon="plus"
            onClick={() => set("addresses", [...p.addresses, { label: "", address: "" }])}
          >
            Add an address
          </Button>
        )}
      </div>
      <div className="space-y-5 rounded-card bg-card p-[18px] shadow-sm">
        <h2 className="!text-[19px] !font-bold !tracking-[-0.025em]">Notifications</h2>
        <Switch
          checked={p.prefs.emailUpdates}
          onChange={(v) => set("prefs", { ...p.prefs, emailUpdates: v })}
          label="Email me about progress on my requests"
        />
        <Switch
          checked={p.prefs.marketing}
          onChange={(v) => set("prefs", { ...p.prefs, marketing: v })}
          label="Send me news and offers from Zulhaco"
        />
        <p className="text-sm text-muted">Quotes, security links and replies to your messages are always sent.</p>
      </div>
      <Button size="lg" loading={busy} onClick={save}>
        Save changes
      </Button>
    </div>
  );
}
