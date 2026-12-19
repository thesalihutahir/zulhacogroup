"use client";
import { useEffect, useRef, useState } from "react";
import { FORM_FIELDS, ARTWORK_DIVISIONS } from "@/lib/forms";
import { ARTWORK_STATUS, DELIVERY, MAX_FILES, MAX_FILE_BYTES, ALLOWED_EXT } from "@/lib/constants";
import { uploadTo, currentToken } from "@/lib/firebase-client";
import { post } from "@/lib/api-client";
import { getAttribution } from "@/lib/attribution";
import { Button, Icon, Progress } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { AccountLogin } from "@/components/AccountAuth";
import { Field, TextInput, Textarea, Select, DatePicker, Checkbox, FileDropzone } from "@/components/ui/forms";
import { fmtISO } from "@/lib/format";
import { useToast } from "@/components/ui/feedback";
import { WorldMark } from "@/components/theme/WorldSync";

const STEPS = ["Service", "Details", "Files", "Contact", "Review"];
const DRAFT = "zg_quote"; // kept on this device so a visitor can sign in (or verify their email) and come back to it
const DRAFT_HOURS = 24;
const blank = {
  division: "",
  serviceSlug: "",
  answers: {},
  artworkStatus: "",
  deadline: "",
  delivery: "delivery",
  city: "",
  name: "",
  organisation: "",
  phone: "",
  email: "",
  consent: false,
  optin: false,
  hp: "",
};
const opt = (arr) => arr.map((o) => ({ value: o, label: o }));

function Dyn({ f, value, onChange, error }) {
  return (
    <Field label={f.label} required={f.required} error={error}>
      {(p) =>
        f.type === "select" ? (
          <Select {...p} value={value || ""} onChange={onChange} options={opt(f.options)} ariaLabel={f.label} />
        ) : f.type === "textarea" ? (
          <Textarea {...p} value={value || ""} onChange={(e) => onChange(e.target.value)} />
        ) : f.type === "date" ? (
          <DatePicker {...p} value={value || ""} onChange={onChange} />
        ) : (
          <TextInput
            {...p}
            type="text"
            placeholder={f.placeholder}
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
          />
        )
      }
    </Field>
  );
}

export default function QuoteWizard({
  divisions,
  services,
  initial = {},
  responseMinutes = 30,
  account = "",
  next = "/request-quote?resume=1",
}) {
  const toast = useToast();
  const [s, setS] = useState({
    ...blank,
    division: initial.division || "",
    serviceSlug: initial.service || "",
    answers: initial.answers || {},
    ...(initial.contact || {}),
  });
  const [step, setStep] = useState(initial.division ? 1 : 0);
  const [files, setFiles] = useState([]);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const opened = useRef(Date.now());

  useEffect(() => {
    if (initial.division && !initial.resume) return;
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null");
      if (d && Date.now() - (d.at || 0) < DRAFT_HOURS * 3600e3) {
        // the account email always wins over anything typed before signing in
        setS((p) => ({ ...p, ...d.s, ...(account ? { email: account } : {}) }));
        setStep(d.step || 0);
      } else localStorage.removeItem(DRAFT);
    } catch {}
  }, []); // eslint-disable-line
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT, JSON.stringify({ s: { ...s, consent: false }, step, at: Date.now() }));
    } catch {}
  }, [s, step]);

  const set = (k, v) => {
    setS((p) => ({ ...p, [k]: v }));
    setErrs((p) => ({ ...p, [k]: undefined }));
  };
  const setAns = (k, v) => {
    setS((p) => ({ ...p, answers: { ...p.answers, [k]: v } }));
    setErrs((p) => ({ ...p, [k]: undefined }));
  };
  const all = [...divisions, { slug: "group", name: "General enquiry" }];
  const fields = FORM_FIELDS[s.division] || [];
  const svc = services.find((x) => x.slug === s.serviceSlug);
  const divName = all.find((d) => d.slug === s.division)?.name;

  function validate() {
    const e = {};
    if (step === 0 && !s.division) e.division = "Choose where your request should go.";
    if (step === 1)
      fields
        .filter((f) => f.required && !s.answers[f.key])
        .forEach((f) => {
          e[f.key] = "This is needed.";
        });
    if (step === 2 && files.some((f) => f.status === "uploading")) e.files = "Please wait for uploads to finish.";
    if (step === 3) {
      if (s.name.trim().length < 2) e.name = "Enter your name.";
      if (s.phone.replace(/\D/g, "").length < 7) e.phone = "Enter a phone or WhatsApp number.";
      if (!account && s.email && !/^\S+@\S+\.\S+$/.test(s.email)) e.email = "Enter a valid email address.";
    }
    setErrs(e);
    return !Object.keys(e).length;
  }
  const goNext = () => {
    if (validate()) {
      setStep((x) => x + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  const back = () => {
    setErrs({});
    setStep((x) => x - 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  async function addFiles(list) {
    const room = MAX_FILES - files.length;
    if (list.length > room) toast.info(`You can attach up to ${MAX_FILES} files.`);
    for (const file of list.slice(0, room)) {
      const ext = file.name.split(".").pop().toLowerCase();
      const item = {
        id: Math.random().toString(36).slice(2),
        name: file.name,
        size: file.size,
        status: "uploading",
        pct: 0,
      };
      if (!ALLOWED_EXT.includes(ext)) {
        setFiles((p) => [...p, { ...item, status: "error", msg: "File type not allowed" }]);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setFiles((p) => [...p, { ...item, status: "error", msg: "Larger than 25 MB" }]);
        continue;
      }
      setFiles((p) => [...p, item]);
      try {
        const r = await uploadTo("quarantine/{uid}", file, (pct) =>
          setFiles((p) => p.map((x) => (x.id === item.id ? { ...x, pct } : x)))
        );
        setFiles((p) => p.map((x) => (x.id === item.id ? { ...x, status: "done", path: r.path, pct: 100 } : x)));
      } catch (e) {
        setFiles((p) =>
          p.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  status: "error",
                  msg: /signed in/i.test(e?.message || "")
                    ? "Please sign in again to attach files."
                    : "Upload failed. Try again.",
                }
              : x
          )
        );
      }
    }
  }

  async function submit() {
    if (!s.consent) {
      setErrs({ consent: "Please agree so we can reply to you." });
      return;
    }
    setBusy(true);
    try {
      const uploaded = files.filter((f) => f.status === "done").map((f) => ({ path: f.path, name: f.name }));
      const token = uploaded.length ? await currentToken() : null;
      const r = await post(
        "/api/requests",
        {
          division: s.division,
          serviceSlug: s.serviceSlug || null,
          serviceTitle: svc?.title || null,
          answers: s.answers,
          artworkStatus: s.artworkStatus || null,
          deadline: s.deadline || null,
          delivery: ARTWORK_DIVISIONS.includes(s.division) ? s.delivery : null,
          city: s.city || null,
          contact: { name: s.name, organisation: s.organisation || null, phone: s.phone, email: account || s.email },
          files: uploaded,
          consent: true,
          marketingOptIn: s.optin,
          hp: s.hp,
          openedAt: opened.current,
          attribution: getAttribution(),
        },
        token
      );
      try {
        localStorage.removeItem(DRAFT);
      } catch {}
      setDone(r);
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  }

  if (done)
    return (
      <div className="mx-auto max-w-xl animate-scale-in rounded-hero bg-card p-7 text-center shadow-md sm:p-10">
        <span className="mx-auto mb-5 grid h-20 w-20 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="check" size={38} />
        </span>
        <h2 className="mb-2 !text-2xl !font-semibold">Request received</h2>
        <p className="mb-6 text-muted">Your reference number is</p>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(done.ref);
            toast.success("Reference copied.");
          }}
          className="mb-6 inline-flex items-center gap-2 rounded-full bg-tint px-5 py-3 text-xl font-semibold tracking-wide tabular-nums transition-colors hover:bg-line"
          aria-label="Copy reference"
        >
          {done.ref}
          <Icon name="file" size={18} />
        </button>
        <ul className="mx-auto mb-8 max-w-sm space-y-3 text-left text-muted">
          <li className="flex gap-3">
            <Icon name="mail" size={20} className="mt-0.5 text-link" />
            It is in your account now, and we emailed you a confirmation.
          </li>
          <li className="flex gap-3">
            <Icon name="clock" size={20} className="mt-0.5 text-link" />
            We aim to respond within {responseMinutes} minutes during working hours.
          </li>
          <li className="flex gap-3">
            <Icon name="quote" size={20} className="mt-0.5 text-link" />
            You will receive a written quotation to approve before any work begins.
          </li>
        </ul>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button href={done.trackUrl} size="lg" icon="truck">
            Track this request
          </Button>
          <Button href="/account/jobs" size="lg" variant="outline">
            My jobs
          </Button>
        </div>
      </div>
    );

  const summary = [
    ["Division", divName ? `${divName}${svc ? ` · ${svc.title}` : ""}` : null],
    ...Object.entries(s.answers)
      .filter(([, v]) => v)
      .map(([k, v]) => [fields.find((f) => f.key === k)?.label || k, v]),
    ["Artwork", ARTWORK_STATUS[s.artworkStatus]],
    ["Needed by", s.deadline ? fmtISO(s.deadline) : null],
    [
      "Files",
      files.filter((f) => f.status === "done").length
        ? `${files.filter((f) => f.status === "done").length} attached`
        : null,
    ],
  ].filter(([, v]) => v);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:gap-8" data-world={s.division || undefined}>
      <WorldMark world={s.division} />
      <div>
        <div className="mb-4">
          <p className="mb-2 flex justify-between text-sm text-muted">
            <span>
              Step {step + 1} of {STEPS.length}
            </span>
            <span className="font-medium text-fg">{STEPS[step]}</span>
          </p>
          <Progress value={((step + 1) / STEPS.length) * 100} />
        </div>
        <div key={step} className="animate-fade-in space-y-5 rounded-card bg-card p-5 shadow-sm sm:p-7">
          {step === 0 && (
            <>
              <h2 className="!text-xl !font-semibold">What do you need?</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {all.map((d) => (
                  <button
                    type="button"
                    key={d.slug}
                    data-world={d.slug}
                    onClick={() => {
                      set("division", d.slug);
                      set("serviceSlug", "");
                      setS((p) => ({ ...p, answers: {} }));
                    }}
                    aria-pressed={s.division === d.slug}
                    className={`flex min-h-[60px] items-center justify-between gap-3 rounded-row p-4 text-left font-medium transition-[box-shadow,background-color] ${s.division === d.slug ? "bg-band text-on-band shadow-md" : "bg-tint text-fg hover:shadow-sm"}`}
                  >
                    {d.name}
                    {s.division === d.slug && <Icon name="check" />}
                  </button>
                ))}
              </div>
              {errs.division && <p className="text-sm text-danger-fg">{errs.division}</p>}
              {s.division && s.division !== "group" && (
                <Field label="Service (optional)">
                  {(p) => (
                    <Select
                      {...p}
                      value={s.serviceSlug}
                      onChange={(v) => set("serviceSlug", v)}
                      placeholder="Not sure / other"
                      ariaLabel="Service"
                      options={[
                        { value: "", label: "Not sure / other" },
                        ...services
                          .filter((x) => x.division === s.division)
                          .map((x) => ({ value: x.slug, label: x.title })),
                      ]}
                    />
                  )}
                </Field>
              )}
            </>
          )}
          {step === 1 && (
            <>
              <h2 className="!text-xl !font-semibold">Tell us the details</h2>
              {fields.map((f) => (
                <Dyn
                  key={f.key}
                  f={f}
                  value={s.answers[f.key]}
                  onChange={(v) => setAns(f.key, v)}
                  error={errs[f.key]}
                />
              ))}
              {ARTWORK_DIVISIONS.includes(s.division) && (
                <>
                  <Field label="Do you have artwork or design files?">
                    {(p) => (
                      <Select
                        {...p}
                        value={s.artworkStatus}
                        onChange={(v) => set("artworkStatus", v)}
                        placeholder="Select…"
                        ariaLabel="Artwork"
                        options={Object.entries(ARTWORK_STATUS).map(([value, label]) => ({ value, label }))}
                      />
                    )}
                  </Field>
                  <Field label="When do you need it?">
                    {(p) => (
                      <DatePicker
                        {...p}
                        value={s.deadline}
                        onChange={(v) => set("deadline", v)}
                        min={new Date().toISOString().slice(0, 10)}
                      />
                    )}
                  </Field>
                </>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <h2 className="!text-xl !font-semibold">
                Files <span className="text-base text-muted">(optional)</span>
              </h2>
              {!account ? (
                <p className="flex gap-3 rounded-row bg-tint p-4 text-[15px]">
                  <Icon name="info" size={20} className="mt-0.5 shrink-0 text-link" />
                  You can attach files once you sign in at the last step. Your answers are kept on this device until
                  then.
                </p>
              ) : (
                <FileDropzone
                  onFiles={addFiles}
                  disabled={files.length >= MAX_FILES}
                  accept={ALLOWED_EXT.map((e) => "." + e).join(",")}
                  label="Drop files here or tap to choose"
                  hint={`Up to ${MAX_FILES} files, 25 MB each. PDF, PNG, JPG, SVG, AI, PSD or ZIP.`}
                />
              )}
              <p className="text-sm text-muted">
                Files are stored privately and scanned for viruses before our team opens them.
              </p>
              {errs.files && <p className="text-sm text-danger-fg">{errs.files}</p>}
              <ul className="space-y-2">
                {files.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-row bg-tint p-3 text-sm">
                    <Icon
                      name={f.status === "error" ? "error" : f.status === "done" ? "success" : "upload"}
                      className={
                        f.status === "error" ? "text-danger-fg" : f.status === "done" ? "text-success-fg" : "text-muted"
                      }
                      size={20}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{f.name}</p>
                      {f.status === "uploading" ? (
                        <Progress value={f.pct} className="mt-1.5" />
                      ) : f.status === "error" ? (
                        <p className="text-danger-fg">{f.msg}</p>
                      ) : (
                        <p className="text-muted">Uploaded</p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))}
                      className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {step === 3 && (
            <>
              <h2 className="!text-xl !font-semibold">How can we reach you?</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Full name" required error={errs.name}>
                  {(p) => (
                    <TextInput
                      {...p}
                      value={s.name}
                      onChange={(e) => set("name", e.target.value)}
                      autoComplete="name"
                    />
                  )}
                </Field>
                <Field label="Organisation">
                  {(p) => (
                    <TextInput
                      {...p}
                      value={s.organisation}
                      onChange={(e) => set("organisation", e.target.value)}
                      autoComplete="organization"
                    />
                  )}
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
                {account ? (
                  <div>
                    <p className="field-label">Email</p>
                    <p className="flex min-h-[48px] items-center gap-2 rounded-lg bg-panel px-3 text-fg">
                      <Icon name="lock" size={16} className="text-muted" />
                      {account}
                    </p>
                    <p className="mt-1 text-xs text-muted">Your account email. Quotes and updates go here.</p>
                  </div>
                ) : (
                  <div>
                    <p className="field-label">Email</p>
                    <p className="flex min-h-[48px] items-center rounded-lg bg-tint px-3 text-[15px] text-muted">
                      Your account email, at the last step
                    </p>
                  </div>
                )}
              </div>
              <Field label="City / delivery location">
                {(p) => <TextInput {...p} value={s.city} onChange={(e) => set("city", e.target.value)} />}
              </Field>
              {ARTWORK_DIVISIONS.includes(s.division) && (
                <Field label="Delivery or collection">
                  {(p) => (
                    <Select
                      {...p}
                      value={s.delivery}
                      onChange={(v) => set("delivery", v)}
                      ariaLabel="Delivery"
                      options={Object.entries(DELIVERY).map(([value, label]) => ({ value, label }))}
                    />
                  )}
                </Field>
              )}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={s.hp}
                onChange={(e) => set("hp", e.target.value)}
                className="absolute -left-[9999px] h-0 w-0 opacity-0"
              />
            </>
          )}
          {step === 4 && (
            <>
              <h2 className="!text-xl !font-semibold">Review and send</h2>
              <dl className="divide-y divide-line rounded-row bg-tint px-4">
                {summary.map(([k, v]) => (
                  <div key={k} className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]">
                    <dt className="text-sm text-muted">{k}</dt>
                    <dd className="whitespace-pre-wrap">{v}</dd>
                  </div>
                ))}
                <div className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]">
                  <dt className="text-sm text-muted">Contact</dt>
                  <dd>
                    {s.name}
                    <br />
                    {s.phone}
                    {account ? ` · ${account}` : ""}
                  </dd>
                </div>
              </dl>
              {!account ? (
                <div className="space-y-3">
                  <p className="flex gap-3 rounded-row bg-tint p-4 text-[15px]">
                    <Icon name="lock" size={20} className="mt-0.5 shrink-0 text-link" />
                    Last step: sign in or create your free account to send this request. Your account keeps every quote,
                    order and invoice in one place, and only you can accept quotes for it.
                  </p>
                  <AccountLogin next={next} startWith="signup" />
                  <p className="text-sm text-muted">
                    Visiting us in person or calling? Our staff can record your request for you, no account needed.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <Checkbox
                      checked={s.consent}
                      onChange={(v) => set("consent", v)}
                      label={
                        <span className="text-sm">
                          I agree that Zulhaco may use these details to respond to my request, as described in the{" "}
                          <a className="underline" href="/privacy" target="_blank" rel="noopener">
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
                    label={
                      <span className="text-sm text-muted">
                        Optional: send me news and offers from Zulhaco. You can unsubscribe at any time.
                      </span>
                    }
                  />
                </>
              )}
            </>
          )}
        </div>
        <StickyBar>
          {step > 0 && (
            <Button variant="outline" onClick={back} disabled={busy} className="shrink-0">
              Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button onClick={goNext} icon="arrow" block className="sm:ml-auto sm:w-auto">
              Continue
            </Button>
          ) : (
            account && (
              <Button onClick={submit} loading={busy} icon="arrow" block className="sm:ml-auto sm:w-auto">
                Send request
              </Button>
            )
          )}
        </StickyBar>
        <div className="h-20 sm:hidden" aria-hidden="true" />
      </div>
      <aside className="hidden lg:block">
        <div className="sticky top-24 rounded-card bg-card p-5 shadow-sm">
          {summary.length ? (
            <dl className="space-y-3 text-sm">
              {summary.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted">{k}</dt>
                  <dd className="truncate">{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted">Your choices will appear here as you go.</p>
          )}
          <p className="mt-6 flex items-start gap-2 text-sm text-muted">
            <Icon name="clock" size={16} className="mt-0.5" />
            We aim to respond within {responseMinutes} minutes during working hours.
          </p>
        </div>
      </aside>
    </div>
  );
}
