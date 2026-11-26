"use client";
import { useRef, useState } from "react";
import { post } from "@/lib/api-client";

export default function ContactForm() {
  const [s, setS] = useState({ name: "", phone: "", email: "", message: "", department: "", consent: false, hp: "" });
  const [state, setState] = useState({ busy: false, err: "", done: null });
  const opened = useRef(Date.now());
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  async function submit(e) {
    e.preventDefault();
    setState({ busy: true, err: "", done: null });
    try {
      const r = await post("/api/requests", { division: "group", answers: { department: s.department, notes: s.message }, contact: { name: s.name, phone: s.phone, email: s.email }, files: [], consent: s.consent, hp: s.hp, openedAt: opened.current });
      setState({ busy: false, err: "", done: r });
    } catch (x) { setState({ busy: false, err: x.message, done: null }); }
  }
  if (state.done) return <div className="card"><h3>Message received</h3><p className="mt-2">Your reference is <strong>{state.done.ref}</strong>. We have emailed you a confirmation.</p></div>;
  return (
    <form onSubmit={submit} className="card space-y-4">
      <div><label className="field-label" htmlFor="cn">Full name *</label><input id="cn" className="input" required minLength={2} value={s.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" /></div>
      <div><label className="field-label" htmlFor="cp">Phone / WhatsApp *</label><input id="cp" className="input" type="tel" required value={s.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" /></div>
      <div><label className="field-label" htmlFor="ce">Email *</label><input id="ce" className="input" type="email" required value={s.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" /></div>
      <div><label className="field-label" htmlFor="cd">Which division is this for?</label><select id="cd" className="input" value={s.department} onChange={(e) => set("department", e.target.value)}><option value="">Not sure</option><option>Zulhaco Prints</option><option>Zulhaco Multimedia</option><option>Zulhaco Apparel</option><option>Zulhaco Aid</option></select></div>
      <div><label className="field-label" htmlFor="cm">Message *</label><textarea id="cm" className="input" rows={5} required value={s.message} onChange={(e) => set("message", e.target.value)} /></div>
      <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={s.hp} onChange={(e) => set("hp", e.target.value)} className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <label className="flex gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" required checked={s.consent} onChange={(e) => set("consent", e.target.checked)} /><span>I agree that Zulhaco may use these details to respond, as described in the <a className="underline" href="/privacy">Privacy Policy</a>.</span></label>
      {state.err && <p role="alert" className="text-red-700">{state.err}</p>}
      <button className="btn btn-cta" disabled={state.busy}>{state.busy ? "Sending…" : "Send message"}</button>
    </form>
  );
}
