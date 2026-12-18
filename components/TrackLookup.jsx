"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

export default function TrackLookup() {
  const toast = useToast();
  const [s, setS] = useState({ ref: "", email: "" }),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  async function go(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await post("/api/track", s);
      setSent(true);
    } catch (x) {
      toast.error(x.message);
    }
    setBusy(false);
  }
  if (sent)
    return (
      <div className="max-w-md animate-scale-in rounded-3xl bg-card p-8 text-center shadow-sm ring-1 ring-line">
        <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="mail" size={28} />
        </span>
        <h2 className="mb-2 !text-2xl">Check your inbox</h2>
        <p className="text-muted">
          If those details match a request, we have emailed a secure tracking link to that address.
        </p>
      </div>
    );
  return (
    <form onSubmit={go} className="max-w-md space-y-5 rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line sm:p-8">
      <Field label="Reference number" required>
        {(p) => (
          <TextInput
            {...p}
            required
            placeholder="ZG-PR-2026-0001"
            value={s.ref}
            onChange={(e) => setS({ ...s, ref: e.target.value })}
            autoCapitalize="characters"
          />
        )}
      </Field>
      <Field label="Email used on the request" required>
        {(p) => (
          <TextInput
            {...p}
            type="email"
            required
            value={s.email}
            onChange={(e) => setS({ ...s, email: e.target.value })}
          />
        )}
      </Field>
      <Button loading={busy} onClick={go} icon="arrow" className="w-full sm:w-auto">
        Email me my tracking link
      </Button>
    </form>
  );
}
