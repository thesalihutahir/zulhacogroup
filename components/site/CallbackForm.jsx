"use client";
import { useState } from "react";
import Link from "next/link";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput, Textarea, Checkbox, RadioGroup } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

/** "Call me back": for visitors who'd rather talk than fill in the full quote form. No account needed. */
export default function CallbackForm({
  division = "group",
  placeholder = "e.g. 500 flyers for an event next week",
  className = "",
}) {
  const toast = useToast();
  const [s, setS] = useState({ name: "", phone: "", need: "", contactBy: "whatsapp", consent: false, website: "" });
  const [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  async function go(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      await post("/api/public/callback", { ...s, division });
      setSent(true);
    } catch (x) {
      toast.error(x.message);
    }
    setBusy(false);
  }
  if (sent)
    return (
      <div
        className={`animate-scale-in rounded-3xl bg-card p-8 text-center text-fg shadow-sm ring-1 ring-line ${className}`}
        role="status"
      >
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="check" size={26} />
        </span>
        <h3 className="mb-2 !text-2xl">Thank you, {s.name.split(" ")[0]}.</h3>
        <p className="text-muted">
          We&rsquo;ll {s.contactBy === "whatsapp" ? "message you on WhatsApp" : "call you"} during working hours.
        </p>
      </div>
    );
  return (
    <form
      onSubmit={go}
      className={`space-y-4 rounded-3xl bg-card p-6 text-fg shadow-sm ring-1 ring-line sm:p-8 ${className}`}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" required>
          {(p) => (
            <TextInput
              {...p}
              required
              autoComplete="name"
              value={s.name}
              onChange={(e) => set("name", e.target.value)}
            />
          )}
        </Field>
        <Field label="Phone / WhatsApp" required>
          {(p) => (
            <TextInput
              {...p}
              required
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="0803 000 0000"
              value={s.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label="What do you need?" required>
        {(p) => (
          <Textarea
            {...p}
            rows={3}
            maxLength={500}
            placeholder={placeholder}
            value={s.need}
            onChange={(e) => set("need", e.target.value)}
          />
        )}
      </Field>
      <RadioGroup
        name="contactBy"
        value={s.contactBy}
        onChange={(v) => set("contactBy", v)}
        options={[
          { value: "whatsapp", label: "WhatsApp me" },
          { value: "call", label: "Call me" },
        ]}
        className="flex flex-wrap gap-x-6"
      />
      {/* Hidden from people; bots tend to fill it in. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
        value={s.website}
        onChange={(e) => set("website", e.target.value)}
      />
      <Checkbox
        checked={s.consent}
        onChange={(v) => set("consent", v)}
        label={
          <span>
            Contact me about this request. See our{" "}
            <Link href="/privacy" className="text-link underline">
              privacy policy
            </Link>
            .
          </span>
        }
      />
      <Button type="submit" loading={busy} icon="arrow" disabled={!s.consent}>
        Ask for a call back
      </Button>
    </form>
  );
}
