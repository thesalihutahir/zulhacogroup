"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Field, TextInput, Checkbox, Select } from "@/components/ui/forms";
import { AID_FUNDS } from "@/lib/constants";
import { useToast } from "@/components/ui/feedback";

export default function DonateForm() {
  const toast = useToast();
  const [s, setS] = useState({ amount: 5000, name: "", email: "", anonymous: false, fund: "General", monthly: false }),
    [busy, setBusy] = useState(false);
  async function go(e) {
    e?.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(s.email)) return toast.error("Enter a valid email for your receipt.");
    if (Number(s.amount) < 100) return toast.error("The minimum donation is ₦100.");
    setBusy(true);
    try {
      const r = await post("/api/donate/init", { ...s, amount: Number(s.amount) });
      window.location.href = r.url;
    } catch (x) {
      toast.error(x.message);
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={go}
      className="max-w-md space-y-5 rounded-[var(--r-card)] bg-card p-6 shadow-md ring-1 ring-line sm:p-8"
    >
      <div>
        <p className="field-label">Choose an amount</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[1000, 5000, 10000, 50000].map((a) => (
            <button
              type="button"
              key={a}
              onClick={() => setS({ ...s, amount: a })}
              className={`min-h-[48px] rounded-[var(--r-btn)] border-2 text-sm transition ${Number(s.amount) === a ? "border-primary bg-primary text-on-primary" : "border-line hover:border-primary/50"}`}
            >
              ₦{a.toLocaleString()}
            </button>
          ))}
        </div>
      </div>
      <Field label="Or enter an amount (₦, minimum 100)">
        {(p) => (
          <TextInput
            {...p}
            type="number"
            min={100}
            value={s.amount}
            onChange={(e) => setS({ ...s, amount: e.target.value })}
          />
        )}
      </Field>
      <Field label="Where should it go?" hint="Choose a focus area, or General for where it is needed most.">
        {(p) => (
          <Select
            {...p}
            value={s.fund}
            onChange={(v) => setS({ ...s, fund: v })}
            ariaLabel="Fund"
            options={AID_FUNDS.map((f) => ({ value: f, label: f }))}
          />
        )}
      </Field>
      <Field label="Name (optional)">
        {(p) => <TextInput {...p} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />}
      </Field>
      <Field label="Email (for your receipt)" required>
        {(p) => (
          <TextInput {...p} type="email" value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} />
        )}
      </Field>
      <Checkbox checked={s.anonymous} onChange={(v) => setS({ ...s, anonymous: v })} label="Keep my name private" />
      <Checkbox
        checked={s.monthly}
        onChange={(v) => setS({ ...s, monthly: v })}
        label="Give this every month (by card; stop any time from the link Paystack emails you)"
      />
      <Button size="lg" loading={busy} icon="arrow" onClick={go} className="w-full !rounded-[var(--r-btn)]">
        Continue to payment
      </Button>
    </form>
  );
}
