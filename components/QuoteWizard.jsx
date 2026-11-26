"use client";
import { useEffect, useRef, useState } from "react";
import { FORM_FIELDS, ARTWORK_DIVISIONS } from "@/lib/forms";
import { ARTWORK_STATUS, DELIVERY, MAX_FILES, MAX_FILE_BYTES, ALLOWED_EXT } from "@/lib/constants";
import { uploadTo, currentToken } from "@/lib/firebase-client";
import { post } from "@/lib/api-client";

const STEPS = ["Service", "Details", "Files", "Contact", "Review"];
const blank = { division: "", serviceSlug: "", answers: {}, artworkStatus: "", deadline: "", delivery: "delivery", city: "", name: "", organisation: "", phone: "", email: "", consent: false, hp: "" };

function Field({ f, value, onChange }) {
  const id = "f-" + f.key;
  return (
    <div>
      <label htmlFor={id} className="field-label">{f.label}{f.required && " *"}</label>
      {f.type === "select" ? (
        <select id={id} className="input" value={value || ""} onChange={(e) => onChange(e.target.value)}><option value="">Select…</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
      ) : f.type === "textarea" ? (
        <textarea id={id} className="input" rows={4} value={value || ""} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} className="input" type={f.type} placeholder={f.placeholder} value={value || ""} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

export default function QuoteWizard({ divisions, services, initial = {} }) {
  const [s, setS] = useState({ ...blank, division: initial.division || "", serviceSlug: initial.service || "" });
  const [step, setStep] = useState(initial.division ? 1 : 0);
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const opened = useRef(Date.now());

  useEffect(() => {
    try { const d = JSON.parse(sessionStorage.getItem("zg_quote") || "null"); if (d && !initial.division) { setS((p) => ({ ...p, ...d.s })); setStep(d.step || 0); } } catch {}
  }, []); // eslint-disable-line
  useEffect(() => { try { sessionStorage.setItem("zg_quote", JSON.stringify({ s, step })); } catch {} }, [s, step]);

  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  const setAns = (k, v) => setS((p) => ({ ...p, answers: { ...p.answers, [k]: v } }));
  const fields = FORM_FIELDS[s.division] || [];
  const svc = services.find((x) => x.slug === s.serviceSlug);

  function validate() {
    if (step === 0 && !s.division) return "Choose a division.";
    if (step === 1) { const m = fields.find((f) => f.required && !s.answers[f.key]); if (m) return `Please fill in: ${m.label}`; }
    if (step === 2 && files.some((f) => f.status === "uploading")) return "Please wait for uploads to finish.";
    if (step === 3) {
      if (s.name.trim().length < 2) return "Enter your name.";
      if (s.phone.replace(/\D/g, "").length < 7) return "Enter a phone or WhatsApp number.";
      if (!/^\S+@\S+\.\S+$/.test(s.email)) return "Enter a valid email address.";
    }
    return "";
  }
  const next = () => { const e = validate(); setErr(e); if (!e) { setStep((x) => x + 1); window.scrollTo({ top: 0 }); } };

  async function addFiles(list) {
    const room = MAX_FILES - files.length;
    for (const file of Array.from(list).slice(0, room)) {
      const ext = file.name.split(".").pop().toLowerCase();
      const item = { id: Math.random().toString(36).slice(2), name: file.name, status: "uploading", pct: 0 };
      if (!ALLOWED_EXT.includes(ext)) { setFiles((p) => [...p, { ...item, status: "error", msg: "File type not allowed" }]); continue; }
      if (file.size > MAX_FILE_BYTES) { setFiles((p) => [...p, { ...item, status: "error", msg: "Larger than 25 MB" }]); continue; }
      setFiles((p) => [...p, item]);
      try {
        const r = await uploadTo("quarantine/{uid}", file, (pct) => setFiles((p) => p.map((x) => (x.id === item.id ? { ...x, pct } : x))), { anonymous: true });
        setFiles((p) => p.map((x) => (x.id === item.id ? { ...x, status: "done", path: r.path } : x)));
      } catch { setFiles((p) => p.map((x) => (x.id === item.id ? { ...x, status: "error", msg: "Upload failed. Try again." } : x))); }
    }
  }

  async function submit() {
    if (!s.consent) return setErr("Please tick the consent box to continue.");
    setBusy(true); setErr("");
    try {
      const uploaded = files.filter((f) => f.status === "done").map((f) => ({ path: f.path, name: f.name }));
      const token = uploaded.length ? await currentToken() : null;
      const r = await post("/api/requests", {
        division: s.division, serviceSlug: s.serviceSlug || null, serviceTitle: svc?.title || null, answers: s.answers,
        artworkStatus: s.artworkStatus || null, deadline: s.deadline || null, delivery: ARTWORK_DIVISIONS.includes(s.division) ? s.delivery : null, city: s.city || null,
        contact: { name: s.name, organisation: s.organisation || null, phone: s.phone, email: s.email }, files: uploaded, consent: true, hp: s.hp, openedAt: opened.current,
      }, token);
      try { sessionStorage.removeItem("zg_quote"); } catch {}
      setDone(r);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  if (done) return (
    <div className="card max-w-xl">
      <h2 className="mb-2">Request received</h2>
      <p>Your reference number is <strong>{done.ref}</strong>. We have emailed you a confirmation with a link to track your request.</p>
      <p className="mt-3"><a className="btn btn-cta" href={done.trackUrl}>Track this request</a></p>
    </div>
  );

  return (
    <div className="max-w-2xl" data-division={s.division || undefined}>
      <ol className="mb-6 flex flex-wrap gap-2 text-sm">{STEPS.map((t, i) => <li key={t} className={`badge ${i === step ? "!bg-ink !text-mist" : ""}`}>{i + 1}. {t}</li>)}</ol>
      <div className="card space-y-4">
        {step === 0 && (<>
          <h2>What do you need?</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[...divisions, { slug: "group", name: "General enquiry" }].map((d) => (
              <button type="button" key={d.slug} data-division={d.slug} onClick={() => { set("division", d.slug); set("serviceSlug", ""); setS((p) => ({ ...p, answers: {} })); }}
                className={`rounded-xl2 border-2 p-4 text-left ${s.division === d.slug ? "border-accent bg-tint" : "border-ink/20"}`}>{d.name}</button>
            ))}
          </div>
          {s.division && s.division !== "group" && (
            <div><label className="field-label" htmlFor="svc">Service (optional)</label>
              <select id="svc" className="input" value={s.serviceSlug} onChange={(e) => set("serviceSlug", e.target.value)}><option value="">Not sure / other</option>{services.filter((x) => x.division === s.division).map((x) => <option key={x.slug} value={x.slug}>{x.title}</option>)}</select></div>
          )}
        </>)}
        {step === 1 && (<>
          <h2>Tell us the details</h2>
          {fields.map((f) => <Field key={f.key} f={f} value={s.answers[f.key]} onChange={(v) => setAns(f.key, v)} />)}
          {ARTWORK_DIVISIONS.includes(s.division) && (<>
            <div><label className="field-label" htmlFor="aw">Do you have artwork or design files?</label>
              <select id="aw" className="input" value={s.artworkStatus} onChange={(e) => set("artworkStatus", e.target.value)}><option value="">Select…</option>{Object.entries(ARTWORK_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label className="field-label" htmlFor="dl">When do you need it?</label><input id="dl" type="date" className="input" value={s.deadline} onChange={(e) => set("deadline", e.target.value)} /></div>
          </>)}
        </>)}
        {step === 2 && (<>
          <h2>Files (optional)</h2>
          <p className="text-slate">Up to {MAX_FILES} files, 25 MB each. PDF, PNG, JPG, SVG, AI, PSD or ZIP. Files are scanned for viruses before our team can open them.</p>
          <input type="file" multiple accept={ALLOWED_EXT.map((e) => "." + e).join(",")} disabled={files.length >= MAX_FILES} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} className="input" />
          <ul className="space-y-2">{files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-lg bg-mist p-3 text-sm"><span className="truncate">{f.name}</span>
              <span>{f.status === "uploading" ? `${f.pct}%` : f.status === "done" ? "✔ uploaded" : <span className="text-red-700">{f.msg}</span>}</span>
              <button type="button" className="underline" onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))}>Remove</button></li>))}</ul>
        </>)}
        {step === 3 && (<>
          <h2>How can we reach you?</h2>
          <div><label className="field-label" htmlFor="n">Full name *</label><input id="n" className="input" value={s.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" /></div>
          <div><label className="field-label" htmlFor="o">Organisation</label><input id="o" className="input" value={s.organisation} onChange={(e) => set("organisation", e.target.value)} autoComplete="organization" /></div>
          <div><label className="field-label" htmlFor="p">Phone / WhatsApp *</label><input id="p" className="input" type="tel" value={s.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" /></div>
          <div><label className="field-label" htmlFor="e">Email *</label><input id="e" className="input" type="email" value={s.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" /></div>
          <div><label className="field-label" htmlFor="c">City / delivery location</label><input id="c" className="input" value={s.city} onChange={(e) => set("city", e.target.value)} /></div>
          {ARTWORK_DIVISIONS.includes(s.division) && <div><label className="field-label" htmlFor="d">Delivery or collection</label><select id="d" className="input" value={s.delivery} onChange={(e) => set("delivery", e.target.value)}>{Object.entries(DELIVERY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>}
          <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={s.hp} onChange={(e) => set("hp", e.target.value)} className="absolute -left-[9999px] h-0 w-0 opacity-0" />
        </>)}
        {step === 4 && (<>
          <h2>Review and send</h2>
          <dl className="grid gap-2 text-sm"><div><dt className="text-slate">Division</dt><dd>{[...divisions, { slug: "group", name: "General enquiry" }].find((d) => d.slug === s.division)?.name}{svc ? ` · ${svc.title}` : ""}</dd></div>
            {Object.entries(s.answers).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-slate">{fields.find((f) => f.key === k)?.label || k}</dt><dd>{v}</dd></div>)}
            <div><dt className="text-slate">Contact</dt><dd>{s.name} · {s.phone} · {s.email}</dd></div><div><dt className="text-slate">Files</dt><dd>{files.filter((f) => f.status === "done").length} attached</dd></div></dl>
          <label className="flex gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={s.consent} onChange={(e) => set("consent", e.target.checked)} /><span>I agree that Zulhaco may use these details to respond to my request, as described in the <a className="underline" href="/privacy" target="_blank">Privacy Policy</a>.</span></label>
        </>)}
        {err && <p role="alert" className="text-red-700">{err}</p>}
        <div className="flex justify-between pt-2">
          <button type="button" className="btn" disabled={step === 0 || busy} onClick={() => { setErr(""); setStep(step - 1); }}>Back</button>
          {step < 4 ? <button type="button" className="btn btn-cta" onClick={next}>Continue</button> : <button type="button" className="btn btn-cta" disabled={busy} onClick={submit}>{busy ? "Sending…" : "Send request"}</button>}
        </div>
      </div>
    </div>
  );
}
