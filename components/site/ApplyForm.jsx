"use client";
import { useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo, currentToken } from "@/lib/firebase-client";
import { Button, Icon, Progress } from "@/components/ui/core";
import { Field, TextInput, Textarea, Checkbox, FileDropzone } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

export default function ApplyForm({ job }) {
  const toast = useToast(),
    opened = useRef(Date.now());
  const [s, setS] = useState({ name: "", email: "", phone: "", cover: "", consent: false, hp: "" }),
    [files, setFiles] = useState([]),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [errs, setErrs] = useState({});
  const set = (k, v) => {
    setS((p) => ({ ...p, [k]: v }));
    setErrs((p) => ({ ...p, [k]: undefined }));
  };
  async function add(list) {
    for (const file of list.slice(0, 2 - files.length)) {
      const ext = file.name.split(".").pop().toLowerCase(),
        item = { id: Math.random().toString(36).slice(2), name: file.name, status: "uploading", pct: 0 };
      if (!["pdf", "docx"].includes(ext)) {
        setFiles((p) => [...p, { ...item, status: "error", msg: "Use a PDF or Word (.docx) file" }]);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setFiles((p) => [...p, { ...item, status: "error", msg: "Larger than 5 MB" }]);
        continue;
      }
      setFiles((p) => [...p, item]);
      try {
        const r = await uploadTo(
          "applications/{uid}",
          file,
          (pct) => setFiles((p) => p.map((x) => (x.id === item.id ? { ...x, pct } : x))),
          { anonymous: true }
        );
        setFiles((p) => p.map((x) => (x.id === item.id ? { ...x, status: "done", path: r.path, pct: 100 } : x)));
      } catch {
        setFiles((p) =>
          p.map((x) => (x.id === item.id ? { ...x, status: "error", msg: "Upload failed. Try again." } : x))
        );
      }
    }
  }
  async function submit(e) {
    e?.preventDefault();
    const er = {};
    if (s.name.trim().length < 2) er.name = "Enter your name.";
    if (s.phone.replace(/\D/g, "").length < 7) er.phone = "Enter a phone number.";
    if (!/^\S+@\S+\.\S+$/.test(s.email)) er.email = "Enter a valid email.";
    if (!s.consent) er.consent = "Please agree to continue.";
    if (files.some((f) => f.status === "uploading")) er.files = "Please wait for the upload to finish.";
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const up = files.filter((f) => f.status === "done").map((f) => ({ path: f.path, name: f.name }));
      await post(
        "/api/public/apply",
        {
          job: job.slug,
          name: s.name,
          email: s.email,
          phone: s.phone,
          cover: s.cover,
          files: up,
          consent: true,
          hp: s.hp,
          openedAt: opened.current,
        },
        up.length ? await currentToken() : null
      );
      setDone(true);
    } catch (x) {
      toast.error(x.message);
    }
    setBusy(false);
  }
  if (done)
    return (
      <div className="animate-scale-in rounded-3xl bg-card p-8 text-center shadow-sm ring-1 ring-line">
        <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="check" size={30} />
        </span>
        <h3 className="mb-2 text-2xl">Application sent</h3>
        <p className="text-muted">Thank you. We will contact you if we would like to take it further.</p>
      </div>
    );
  return (
    <form onSubmit={submit} noValidate className="space-y-5 rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line sm:p-8">
      <h2 className="!text-2xl">Apply for this role</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" required error={errs.name}>
          {(p) => <TextInput {...p} value={s.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />}
        </Field>
        <Field label="Phone" required error={errs.phone}>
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
      <Field label="A few words about you">
        {(p) => <Textarea {...p} rows={4} value={s.cover} onChange={(e) => set("cover", e.target.value)} />}
      </Field>
      <div className="space-y-2">
        <p className="field-label !mb-0">Your CV (PDF or Word, up to 2 files)</p>
        <FileDropzone
          onFiles={add}
          disabled={files.length >= 2}
          accept=".pdf,.docx"
          label="Drop your CV or tap to choose"
        />
        {errs.files && <p className="text-sm text-danger-fg">{errs.files}</p>}
        <ul className="space-y-2">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-panel/60 p-3 text-sm">
              <Icon
                name={f.status === "error" ? "error" : f.status === "done" ? "success" : "upload"}
                size={20}
                className={
                  f.status === "error" ? "text-danger-fg" : f.status === "done" ? "text-success-fg" : "text-muted"
                }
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
                aria-label="Remove"
                onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))}
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      </div>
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
              I agree that Zulhaco may use these details to consider my application, as described in the{" "}
              <a className="underline" href="/privacy" target="_blank" rel="noopener">
                Privacy Policy
              </a>
              .
            </span>
          }
        />
        {errs.consent && <p className="mt-1 text-sm text-danger-fg">{errs.consent}</p>}
      </div>
      <Button size="lg" icon="arrow" loading={busy} onClick={submit}>
        Submit application
      </Button>
    </form>
  );
}
