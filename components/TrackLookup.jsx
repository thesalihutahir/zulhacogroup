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
      <div className="rounded-card bg-card p-6 text-center shadow-sm">
        <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="mail" size={28} />
        </span>
        <h2 className="mb-2 !text-xl !font-semibold">Check your inbox</h2>
        <p className="text-muted">
          If those details match a request, we have emailed a secure tracking link to that address.
        </p>
      </div>
    );
  return (
    <form onSubmit={go} className="space-y-5 rounded-card bg-card p-5 shadow-sm sm:p-6">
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
      <Button loading={busy} onClick={go} icon="arrow" className="w-full">
        Email me my tracking link
      </Button>
    </form>
  );
}
