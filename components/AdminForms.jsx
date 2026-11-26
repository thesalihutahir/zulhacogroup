"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "firebase/auth";
import { fbAuth, uploadTo } from "@/lib/firebase-client";
import { post } from "@/lib/api-client";
import { REQUEST_STATUS, ORDER_STATUS, ORDER_FLOW, QUOTE_STATUS, ROLES, DIVISION_CODES } from "@/lib/constants";
import { SCHEMAS } from "@/lib/schema";
import { naira } from "@/lib/format";

function useAct() {
  const router = useRouter();
  const [st, setSt] = useState({ busy: false, err: "", ok: "" });
  const run = async (fn, okMsg = "Saved.") => {
    setSt({ busy: true, err: "", ok: "" });
    try { const r = await fn(); setSt({ busy: false, err: "", ok: okMsg }); router.refresh(); return r; }
    catch (e) { setSt({ busy: false, err: e.message, ok: "" }); }
  };
  return [st, run, router];
}
const Msg = ({ st }) => (<>{st.err && <p role="alert" className="text-red-700">{st.err}</p>}{st.ok && <p className="text-emerald-800">{st.ok}</p>}</>);

export function AdminLogin() {
  const router = useRouter();
  const [s, setS] = useState({ email: "", password: "" }); const [st, setSt] = useState({ busy: false, err: "", ok: "" });
  async function go(e) {
    e.preventDefault(); setSt({ busy: true, err: "", ok: "" });
    try {
      const c = await signInWithEmailAndPassword(fbAuth(), s.email, s.password);
      await post("/api/session", { idToken: await c.user.getIdToken(), kind: "staff" });
      router.replace("/admin"); router.refresh();
    } catch (x) { try { await signOut(fbAuth()); } catch {} setSt({ busy: false, ok: "", err: x.message?.includes("staff") || x.message?.includes("disabled") ? x.message : "Email or password is incorrect." }); }
  }
  async function reset() { try { await sendPasswordResetEmail(fbAuth(), s.email); setSt({ busy: false, err: "", ok: "If that account exists, a reset email was sent." }); } catch { setSt({ busy: false, ok: "", err: "Enter your email first." }); } }
  return (
    <form onSubmit={go} className="card w-full max-w-sm space-y-4">
      <h1 className="!text-3xl">Staff sign in</h1>
      <div><label className="field-label" htmlFor="le">Email</label><input id="le" type="email" required className="input" value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} autoComplete="username" /></div>
      <div><label className="field-label" htmlFor="lp">Password</label><input id="lp" type="password" required className="input" value={s.password} onChange={(e) => setS({ ...s, password: e.target.value })} autoComplete="current-password" /></div>
      <Msg st={st} /><button className="btn btn-cta w-full" disabled={st.busy}>{st.busy ? "Signing in…" : "Sign in"}</button>
      <button type="button" className="text-sm underline" onClick={reset}>Forgot password?</button>
    </form>
  );
}
export function AdminSignOut() {
  const router = useRouter();
  return <button className="btn btn-sm !border-mist !text-mist" onClick={async () => { await fetch("/api/session", { method: "DELETE" }); try { await signOut(fbAuth()); } catch {} router.replace("/admin/login"); router.refresh(); }}>Sign out</button>;
}

export function RequestActions({ id, status, assignedTo, staffList }) {
  const [st, run] = useAct();
  const [a, setA] = useState(assignedTo || ""); const [s, setS] = useState(status); const [note, setNote] = useState(""); const [body, setBody] = useState("");
  const call = (b, m) => run(() => post(`/api/admin/requests/${id}`, b), m);
  return (
    <div className="card space-y-5">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]"><select className="input" value={a} onChange={(e) => setA(e.target.value)}><option value="">Unassigned</option>{staffList.map((u) => <option key={u.uid} value={u.uid}>{u.name || u.email}</option>)}</select><button className="btn btn-sm" disabled={st.busy} onClick={() => call({ action: "assign", uid: a })}>Assign</button></div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><select className="input" value={s} onChange={(e) => setS(e.target.value)}>{Object.entries(REQUEST_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><input className="input" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn btn-sm" disabled={st.busy} onClick={() => call({ action: "status", status: s, note })}>Update</button></div>
      <div><textarea className="input" rows={3} placeholder="Write a message to the customer, or an internal note…" value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="mt-2 flex flex-wrap gap-2"><button className="btn btn-cta btn-sm" disabled={st.busy || !body.trim()} onClick={async () => { await call({ action: "message", body }, "Sent to customer."); setBody(""); }}>Send to customer</button><button className="btn btn-sm" disabled={st.busy || !body.trim()} onClick={async () => { await call({ action: "note", body }, "Note saved."); setBody(""); }}>Save internal note</button></div></div>
      <Msg st={st} />
    </div>
  );
}

export function StaffUpload({ requestId }) {
  const [st, run] = useAct(); const [vis, setVis] = useState("customer"); const [proof, setProof] = useState(false); const [pct, setPct] = useState(0);
  async function pick(file) {
    if (!file) return;
    await run(async () => {
      const r = await uploadTo("staff/{uid}", file, setPct);
      await post("/api/admin/files", { requestId, path: r.path, name: file.name, visibility: vis, kind: proof ? "proof" : "file" });
    }, "File attached.");
    setPct(0);
  }
  return (
    <div className="space-y-2"><div className="flex flex-wrap items-center gap-3 text-sm">
      <select className="input !min-h-[40px] !w-auto" value={vis} onChange={(e) => setVis(e.target.value)}><option value="customer">Visible to customer</option><option value="internal">Internal only</option></select>
      <label className="flex items-center gap-2"><input type="checkbox" checked={proof} onChange={(e) => setProof(e.target.checked)} /> Proof</label></div>
      <input type="file" className="input" disabled={st.busy} onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />{pct > 0 && <p className="text-sm">Uploading {pct}%</p>}<Msg st={st} /></div>
  );
}

const emptyLine = { description: "", qty: 1, unitPrice: 0 };
export function QuoteEditor({ requestId, quotes, hasOrder }) {
  const [st, run, router] = useAct();
  const [qid, setQid] = useState(null); const [lines, setLines] = useState([{ ...emptyLine }]); const [notes, setNotes] = useState(""); const [days, setDays] = useState(14);
  const total = lines.reduce((s, l) => s + Number(l.qty || 0) * Number(l.unitPrice || 0), 0);
  const load = (q) => { setQid(q.id); setLines(q.items.map((i) => ({ ...i }))); setNotes(q.notes || ""); setDays(q.validDays || 14); };
  const body = () => ({ requestId, quoteId: qid || undefined, items: lines.map((l) => ({ description: l.description, qty: Number(l.qty), unitPrice: Number(l.unitPrice) })), notes, validDays: Number(days) });
  const setL = (i, k, v) => setLines((p) => p.map((l, n) => (n === i ? { ...l, [k]: v } : l)));
  const reset = () => { setQid(null); setLines([{ ...emptyLine }]); setNotes(""); };
  return (
    <div className="space-y-5">
      {quotes.map((q) => (
        <div key={q.id} className="card"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Quote v{q.version} · {naira(q.total)}</strong><span className="badge">{QUOTE_STATUS[q.status]}</span></div>
          <p className="mt-1 text-sm text-slate">By {q.createdByName}{q.approvedByName ? ` · approved by ${q.approvedByName}` : ""}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {["draft", "pending_approval"].includes(q.status) && <><button className="btn btn-sm" onClick={() => load(q)}>Edit</button><button className="btn btn-cta btn-sm" disabled={st.busy} onClick={() => run(() => post("/api/admin/quotes", { action: "approve_send", quoteId: q.id }), "Quote sent to customer.")}>Approve and send</button></>}
            {q.status === "sent" && <button className="btn btn-sm" disabled={st.busy} onClick={() => { const n = prompt("How did the customer accept? (e.g. phone call, WhatsApp)"); if (n !== null) run(() => post("/api/admin/quotes", { action: "mark_accepted", quoteId: q.id, note: n }), "Marked as accepted."); }}>Mark accepted (offline)</button>}
            {q.status === "accepted" && !hasOrder && <button className="btn btn-cta btn-sm" disabled={st.busy} onClick={async () => { const r = await run(() => post("/api/admin/orders", { quoteId: q.id }), "Order created."); if (r?.id) router.push(`/admin/orders/${r.id}`); }}>Create order</button>}
          </div></div>))}
      <div className="card space-y-3"><h3>{qid ? "Edit draft" : "New quote"}</h3>
        {lines.map((l, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_80px_130px_auto]"><input className="input" placeholder="Description" value={l.description} onChange={(e) => setL(i, "description", e.target.value)} /><input className="input" type="number" min="0" step="any" value={l.qty} onChange={(e) => setL(i, "qty", e.target.value)} /><input className="input" type="number" step="any" value={l.unitPrice} onChange={(e) => setL(i, "unitPrice", e.target.value)} /><button className="btn btn-sm" onClick={() => setLines((p) => p.filter((_, n) => n !== i))} disabled={lines.length === 1}>✕</button></div>))}
        <button className="btn btn-sm" onClick={() => setLines((p) => [...p, { ...emptyLine }])}>+ Add line</button>
        <textarea className="input" rows={2} placeholder="Notes for the customer (payment terms, delivery, validity…)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex flex-wrap items-center gap-3"><label className="text-sm">Valid for <input type="number" className="input !inline-block !w-20" value={days} onChange={(e) => setDays(e.target.value)} /> days</label><strong>Total {naira(total)}</strong></div>
        <div className="flex flex-wrap gap-2"><button className="btn btn-sm" disabled={st.busy} onClick={async () => { const r = await run(() => post("/api/admin/quotes", { action: "save", ...body() }), "Draft saved."); if (r) reset(); }}>Save draft</button><button className="btn btn-sm" disabled={st.busy} onClick={async () => { const r = await run(() => post("/api/admin/quotes", { action: "submit", ...body() }), "Submitted for approval."); if (r) reset(); }}>Submit for approval</button></div><Msg st={st} /></div>
    </div>
  );
}

export function OrderActions({ order, canPay }) {
  const [st, run] = useAct();
  const flow = ORDER_FLOW[order.division] || ORDER_FLOW.core;
  const all = [...new Set([...flow, "on_hold", "cancelled"])];
  const [s, setS] = useState(order.status); const [note, setNote] = useState(""); const [notify, setNotify] = useState(true);
  const [p, setP] = useState({ amount: "", method: "transfer", reference: "", note: "" });
  const [d, setD] = useState({ dueDate: order.dueDate || "", method: order.delivery?.method || "delivery", address: order.delivery?.address || "" });
  const call = (b, m) => run(() => post(`/api/admin/orders/${order.id}`, b), m);
  return (
    <div className="space-y-5">
      <div className="card space-y-3"><h3>Update status</h3>
        <select className="input" value={s} onChange={(e) => setS(e.target.value)}>{all.map((k) => <option key={k} value={k}>{ORDER_STATUS[k]}</option>)}</select>
        <input className="input" placeholder="Note shown to customer (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />Email the customer</label>
        <button className="btn btn-cta btn-sm" disabled={st.busy} onClick={() => call({ action: "status", status: s, note, notify })}>Update</button></div>
      <div className="card space-y-3"><h3>Delivery and timing</h3>
        <input className="input" type="date" value={d.dueDate} onChange={(e) => setD({ ...d, dueDate: e.target.value })} />
        <select className="input" value={d.method} onChange={(e) => setD({ ...d, method: e.target.value })}><option value="delivery">Delivery</option><option value="collection">Collection from Kaduna</option></select>
        <input className="input" placeholder="Delivery address / city" value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} />
        <button className="btn btn-sm" disabled={st.busy} onClick={() => call({ action: "details", ...d })}>Save</button></div>
      {canPay && <div className="card space-y-3"><h3>Record a payment</h3>
        <input className="input" type="number" min="0" step="any" placeholder="Amount (₦)" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} />
        <select className="input" value={p.method} onChange={(e) => setP({ ...p, method: e.target.value })}><option value="transfer">Bank transfer</option><option value="cash">Cash</option><option value="paystack">Paystack</option><option value="other">Other</option></select>
        <input className="input" placeholder="Reference (optional)" value={p.reference} onChange={(e) => setP({ ...p, reference: e.target.value })} />
        <button className="btn btn-sm" disabled={st.busy || !p.amount} onClick={async () => { await call({ action: "payment", ...p, amount: Number(p.amount) }, "Payment recorded."); setP({ ...p, amount: "", reference: "" }); }}>Record payment</button></div>}
      <Msg st={st} />
    </div>
  );
}

export function ContentForm({ type, id, initial, canPublish, divisions }) {
  const schema = SCHEMAS[type];
  const [st, run, router] = useAct();
  const [v, setV] = useState(() => ({ ...Object.fromEntries(schema.fields.map((f) => [f.key, f.type === "checkbox" ? false : f.type === "images" ? [] : ""])), ...initial, date: initial?.date ? new Date(initial.date).toISOString().slice(0, 10) : "" }));
  const [up, setUp] = useState(0);
  const set = (k, x) => setV((p) => ({ ...p, [k]: x }));
  async function addImage(f, file) {
    if (!file) return;
    try { const r = await uploadTo(`public/${type}`, file, setUp); set(f.key, [...(v[f.key] || []), r.url].slice(0, f.max || 12)); setUp(0); }
    catch (e) { alert("Upload failed. Use PNG, JPG, WebP or SVG under 10 MB, and make sure you are signed in."); }
  }
  async function save() {
    const r = await run(() => post(`/api/admin/content/${type}`, { id: id === "new" ? undefined : id, data: v }), "Saved.");
    if (r?.publishedForced) alert("Saved as a draft. Your role cannot publish.");
    if (r && id === "new") router.replace(`/admin/content/${type}/${r.id}`);
  }
  async function del() { if (confirm("Delete this item permanently?")) { const r = await run(() => post(`/api/admin/content/${type}`, { action: "delete", id }), "Deleted."); if (r) router.replace(`/admin/content/${type}`); } }
  return (
    <div className="card max-w-2xl space-y-4">
      {schema.fields.map((f) => (
        <div key={f.key}>
          {f.type === "checkbox" ? <label className="flex gap-3"><input type="checkbox" className="h-5 w-5" disabled={!canPublish} checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} />{f.label}{!canPublish && " (your role saves drafts only)"}</label> : (<>
            <label className="field-label">{f.label}{f.required && " *"}</label>
            {f.type === "textarea" ? <textarea className="input" rows={f.rows || 3} value={v[f.key] || ""} onChange={(e) => set(f.key, e.target.value)} />
              : f.type === "division" ? <select className="input" value={v[f.key] || ""} onChange={(e) => set(f.key, e.target.value)}><option value="">Select…</option>{[...divisions, { slug: "group", name: "Group (general)" }].map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select>
              : f.type === "images" ? (<div className="space-y-2"><div className="flex flex-wrap gap-2">{(v[f.key] || []).map((u) => <div key={u} className="relative"><img src={u} alt="" className="h-20 w-20 rounded object-cover" /><button type="button" className="absolute -right-2 -top-2 rounded-full bg-ink px-2 text-mist" onClick={() => set(f.key, v[f.key].filter((x) => x !== u))}>×</button></div>)}</div><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="input" onChange={(e) => { addImage(f, e.target.files[0]); e.target.value = ""; }} />{up > 0 && <p className="text-sm">Uploading {up}%</p>}</div>)
              : <input className="input" type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"} value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} />}
          </>)}
        </div>
      ))}
      <Msg st={st} />
      <div className="flex flex-wrap gap-3"><button className="btn btn-cta" disabled={st.busy} onClick={save}>Save</button>{id !== "new" && canPublish && <button className="btn" disabled={st.busy} onClick={del}>Delete</button>}</div>
    </div>
  );
}

export function UserForm({ divisions, user, onDone }) {
  const [st, run] = useAct(); const [link, setLink] = useState("");
  const [u, setU] = useState(user || { email: "", name: "", roles: [], divisions: [], active: true });
  const tog = (k, x) => setU((p) => ({ ...p, [k]: p[k].includes(x) ? p[k].filter((y) => y !== x) : [...p[k], x] }));
  return (
    <div className="card space-y-3">
      <h3>{user ? `Edit ${user.name}` : "Add staff member"}</h3>
      <input className="input" placeholder="Full name" value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} />
      <input className="input" type="email" placeholder="Email" disabled={!!user} value={u.email} onChange={(e) => setU({ ...u, email: e.target.value })} />
      <div><p className="field-label">Roles (a person can hold several)</p><div className="flex flex-wrap gap-3">{Object.entries(ROLES).map(([k, v]) => <label key={k} className="flex gap-2 text-sm"><input type="checkbox" checked={u.roles.includes(k)} onChange={() => tog("roles", k)} />{v}</label>)}</div></div>
      <div><p className="field-label">Divisions (for Division Manager and Sales / Support)</p><div className="flex flex-wrap gap-3">{divisions.map((d) => <label key={d.slug} className="flex gap-2 text-sm"><input type="checkbox" checked={u.divisions.includes(d.slug)} onChange={() => tog("divisions", d.slug)} />{d.name}</label>)}</div></div>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={u.active} onChange={(e) => setU({ ...u, active: e.target.checked })} />Active</label>
      <button className="btn btn-cta btn-sm" disabled={st.busy} onClick={async () => { const r = await run(() => post("/api/admin/users", u), "Saved."); if (r?.resetLink) setLink(r.resetLink); }}>Save</button>
      {link && <div className="rounded-lg bg-cta/30 p-3 text-sm break-all"><p className="mb-1">Send this one-time link to the new user so they can set a password:</p><code>{link}</code></div>}
      <Msg st={st} />
    </div>
  );
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const toT = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromT = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
export function SettingsForm({ settings, divisions }) {
  const [st, run] = useAct();
  const [s, setS] = useState({ ...settings, phonesT: (settings.phones || []).join("\n"), hoursT: (settings.hoursText || []).join("\n"), notifyT: (settings.notifyEmails || []).join("\n") });
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  const lines = (t) => t.split("\n").map((x) => x.trim()).filter(Boolean);
  const save = () => run(() => post("/api/admin/settings", {
    phones: lines(s.phonesT), email: s.email, address: s.address, whatsapp: s.whatsapp || "", hoursText: lines(s.hoursT), schedule: s.schedule,
    notifyEmails: lines(s.notifyT), divisionEmails: Object.fromEntries(Object.entries(s.divisionEmails || {}).filter(([, v]) => v)),
    quoteThreshold: Number(s.quoteThreshold), allowSelfApproval: !!s.allowSelfApproval, donationsEnabled: !!s.donationsEnabled,
    responseTargetMinutes: Number(s.responseTargetMinutes), warnAfterMinutes: Number(s.warnAfterMinutes), social: s.social || {},
  }));
  return (
    <div className="card max-w-2xl space-y-4">
      <div><label className="field-label">Phone numbers (one per line)</label><textarea className="input" rows={2} value={s.phonesT} onChange={(e) => set("phonesT", e.target.value)} /></div>
      <div><label className="field-label">WhatsApp number</label><input className="input" value={s.whatsapp || ""} onChange={(e) => set("whatsapp", e.target.value)} /></div>
      <div><label className="field-label">Public email</label><input className="input" value={s.email} onChange={(e) => set("email", e.target.value)} /></div>
      <div><label className="field-label">Address</label><input className="input" value={s.address} onChange={(e) => set("address", e.target.value)} /></div>
      <div><label className="field-label">Working hours text shown on the site (one per line)</label><textarea className="input" rows={2} value={s.hoursT} onChange={(e) => set("hoursT", e.target.value)} /></div>
      <div><p className="field-label">Working schedule (West Africa Time). Used by the response-time clock.</p>
        {DAYS.map((d, i) => { const w = s.schedule?.[i]; return (
          <div key={d} className="mb-1 grid grid-cols-[100px_auto_auto_auto] items-center gap-2 text-sm"><span>{d}</span>
            <label className="flex gap-1"><input type="checkbox" checked={!w} onChange={(e) => set("schedule", { ...s.schedule, [i]: e.target.checked ? null : [540, 1020] })} />Closed</label>
            {w && <><input type="time" className="input !min-h-[36px]" value={toT(w[0])} onChange={(e) => set("schedule", { ...s.schedule, [i]: [fromT(e.target.value), w[1]] })} /><input type="time" className="input !min-h-[36px]" value={toT(w[1])} onChange={(e) => set("schedule", { ...s.schedule, [i]: [w[0], fromT(e.target.value)] })} /></>}</div>); })}</div>
      <div><label className="field-label">Staff notification emails (one per line)</label><textarea className="input" rows={2} value={s.notifyT} onChange={(e) => set("notifyT", e.target.value)} /></div>
      <div><p className="field-label">Division inboxes (optional)</p>{divisions.map((d) => <input key={d.slug} className="input mb-2" placeholder={`${d.name} email`} value={s.divisionEmails?.[d.slug] || ""} onChange={(e) => set("divisionEmails", { ...s.divisionEmails, [d.slug]: e.target.value })} />)}</div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="field-label">Quote approval threshold (₦)</label><input type="number" className="input" value={s.quoteThreshold} onChange={(e) => set("quoteThreshold", e.target.value)} /></div>
        <div><label className="field-label">Reminder after (working min)</label><input type="number" className="input" value={s.warnAfterMinutes} onChange={(e) => set("warnAfterMinutes", e.target.value)} /></div>
        <div><label className="field-label">Response target (working min)</label><input type="number" className="input" value={s.responseTargetMinutes} onChange={(e) => set("responseTargetMinutes", e.target.value)} /></div></div>
      <label className="flex gap-3"><input type="checkbox" className="h-5 w-5" checked={!!s.allowSelfApproval} onChange={(e) => set("allowSelfApproval", e.target.checked)} />Allow approving quotes you created (above the threshold)</label>
      <label className="flex gap-3"><input type="checkbox" className="h-5 w-5" checked={!!s.donationsEnabled} onChange={(e) => set("donationsEnabled", e.target.checked)} />Donations open (turn on only after Paystack confirms)</label>
      <Msg st={st} /><button className="btn btn-cta" disabled={st.busy} onClick={save}>Save settings</button>
    </div>
  );
}
