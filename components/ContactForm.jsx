"use client";
import { useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { getAttribution } from "@/lib/attribution";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput, Textarea, Select, Checkbox } from "@/components/ui/forms";
import { mainUrl } from "@/lib/core/division-address.js";
import { useToast } from "@/components/ui/feedback";

const DEPTS = [
  ["", "Not sure"],
  ["Zulhaco Prints", "Zulhaco Prints"],
  ["Zulhaco Multimedia", "Zulhaco Multimedia"],
  ["Zulhaco Apparel", "Zulhaco Apparel"],
  ["Zulhaco Aid", "Zulhaco Aid"],
].map(([value, label]) => ({ value, label }));

export default function ContactForm({ department = "" }) {
  const toast = useToast();
  const [s, setS] = useState({
    name: "",
    phone: "",
    email: "",
    message: "",
    department,
    consent: false,
    optin: false,
    hp: "",
  });
  const [busy, setBusy] = useState(false),
    [done, setDone] = useState(null),
    [errs, setErrs] = useState({});
  const opened = useRef(Date.now());
  const set = (k, v) => {
    setS((p) => ({ ...p, [k]: v }));
    setErrs((p) => ({ ...p, [k]: undefined }));
  };
  function validate() {
    const e = {};
    if (s.name.trim().length < 2) e.name = "Enter your name.";
    if (s.phone.replace(/\D/g, "").length < 7) e.phone = "Enter a phone or WhatsApp number.";
    if (!/^\S+@\S+\.\S+$/.test(s.email)) e.email = "Enter a valid email address.";
    if (s.message.trim().length < 5) e.message = "Tell us how we can help.";
    if (!s.consent) e.consent = "Please agree so we can reply to you.";
    setErrs(e);
    return !Object.keys(e).length;
  }
  async function submit(ev) {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const r = await post("/api/requests", {
        division: "group",
        answers: { department: s.department, notes: s.message },
        contact: { name: s.name, phone: s.phone, email: s.email },
        files: [],
        consent: true,
        hp: s.hp,
        openedAt: opened.current,
      });
      setDone(r);
      toast.success("Message sent.");
    } catch (x) {
      toast.error(x.message);
    }
    setBusy(false);
  }
  if (done)
    return (
      <div className="grid place-items-center rounded-card bg-card p-10 text-center shadow-sm animate-scale-in">
        <span className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="check" size={30} />
        </span>
        <h3 className="mb-2 text-2xl">Message received</h3>
        <p className="text-muted">
          Your reference is <strong className="text-fg">{done.ref}</strong>. We have emailed you a confirmation.
        </p>
      </div>
    );
  return (
    <form onSubmit={submit} noValidate className="space-y-5 rounded-card bg-card p-6 shadow-sm sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" required error={errs.name}>
          {(p) => <TextInput {...p} value={s.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />}
        </Field>
        <Field label="Phone / WhatsApp" required error={errs.phone}>
          {(p) => (
            <TextInput
              {...p}
              type="tel"
              value={s.phone}
              onChange={(e) => set("phone", e.target.value)}
              autoComplete="tel"
            />
          )}
        </Field>
      </div>
      <Field label="Email" required error={errs.email}>
        {(p) => (
          <TextInput
            {...p}
            type="email"
            value={s.email}
            onChange={(e) => set("email", e.target.value)}
            autoComplete="email"
          />
        )}
      </Field>
      <Field label="Which division is this for?">
        {(p) => (
          <Select
            {...p}
            value={s.department}
            onChange={(v) => set("department", v)}
            options={DEPTS}
            ariaLabel="Division"
          />
        )}
      </Field>
      <Field label="Message" required error={errs.message}>
        {(p) => <Textarea {...p} rows={5} value={s.message} onChange={(e) => set("message", e.target.value)} />}
      </Field>
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={s.hp}
        onChange={(e) => set("hp", e.target.value)}
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />
      <div>
        <Checkbox
          checked={s.consent}
          onChange={(v) => set("consent", v)}
          label={
            <span className="text-sm">
              I agree that Zulhaco may use these details to reply, as described in the{" "}
              <a className="underline" href={mainUrl("/privacy")}>
                Privacy Policy
              </a>
              .
            </span>
          }
        />
        {errs.consent && <p className="mt-1 text-sm text-danger-fg">{errs.consent}</p>}
      </div>
      <Checkbox
        checked={s.optin}
        onChange={(v) => set("optin", v)}
        label={<span className="text-sm text-muted">Optional: send me news and offers from Zulhaco.</span>}
      />
      <Button size="lg" loading={busy} onClick={submit} className="w-full sm:w-auto">
        Send message
      </Button>
    </form>
  );
}
