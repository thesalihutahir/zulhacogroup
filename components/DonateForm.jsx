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
  const chip = (on) =>
    `min-h-[44px] rounded-full px-4 text-[15px] font-medium transition-colors ${on ? "bg-primary text-on-primary" : "bg-tint text-fg hover:bg-line"}`;
  return (
    <form onSubmit={go} className="space-y-5 rounded-card bg-card p-5 shadow-sm sm:p-6">
      <div role="radiogroup" aria-label="How often" className="grid grid-cols-2 gap-1 rounded-full bg-tint p-1">
        {[
          [false, "One time"],
          [true, "Monthly"],
        ].map(([v, l]) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={s.monthly === v}
            onClick={() => setS({ ...s, monthly: v })}
            className={`min-h-[40px] rounded-full text-[15px] font-medium transition-colors ${s.monthly === v ? "bg-card shadow-sm" : "text-muted"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {s.monthly && (
        <p className="-mt-2 text-sm text-muted">Paid by card. Stop any time from the link Paystack emails you.</p>
      )}
      <div>
        <p className="field-label">Amount</p>
        <div className="flex flex-wrap gap-2">
          {[1000, 5000, 10000, 50000].map((a) => (
            <button
              type="button"
              key={a}
              onClick={() => setS({ ...s, amount: a })}
              className={chip(Number(s.amount) === a)}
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
            inputMode="numeric"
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
        {(p) => (
          <TextInput {...p} autoComplete="name" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
        )}
      </Field>
      <Field label="Email (for your receipt)" required>
        {(p) => (
          <TextInput
            {...p}
            type="email"
            autoComplete="email"
            value={s.email}
            onChange={(e) => setS({ ...s, email: e.target.value })}
          />
        )}
      </Field>
      <Checkbox checked={s.anonymous} onChange={(v) => setS({ ...s, anonymous: v })} label="Keep my name private" />
      <Button size="lg" loading={busy} icon="arrow" onClick={go} className="w-full">
        {s.monthly ? "Give" : "Donate"} ₦{(Number(s.amount) || 0).toLocaleString()}
        {s.monthly ? " a month" : ""}
      </Button>
      <p className="text-center text-xs text-muted">Payments are processed securely by Paystack.</p>
    </form>
  );
}
