"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";

export default function DonateForm() {
  const [s, setS] = useState({ amount: 5000, name: "", email: "", anonymous: false, note: "" });
  const [st, setSt] = useState({ busy: false, err: "" });
  async function go(e) {
    e.preventDefault(); setSt({ busy: true, err: "" });
    try { const r = await post("/api/donate/init", { ...s, amount: Number(s.amount) }); window.location.href = r.url; }
    catch (x) { setSt({ busy: false, err: x.message }); }
  }
  return (
    <form onSubmit={go} className="card max-w-md space-y-4">
      <div className="flex flex-wrap gap-2">{[1000, 5000, 10000, 50000].map((a) => <button type="button" key={a} onClick={() => setS({ ...s, amount: a })} className={`btn btn-sm ${Number(s.amount) === a ? "!bg-ink !text-mist" : ""}`}>₦{a.toLocaleString()}</button>)}</div>
      <div><label className="field-label" htmlFor="da">Amount (₦, minimum 100)</label><input id="da" type="number" min={100} required className="input" value={s.amount} onChange={(e) => setS({ ...s, amount: e.target.value })} /></div>
      <div><label className="field-label" htmlFor="dn">Name (optional)</label><input id="dn" className="input" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></div>
      <div><label className="field-label" htmlFor="de">Email (for your receipt) *</label><input id="de" type="email" required className="input" value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} /></div>
      <label className="flex gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={s.anonymous} onChange={(e) => setS({ ...s, anonymous: e.target.checked })} />Keep my name private</label>
      {st.err && <p role="alert" className="text-red-700">{st.err}</p>}
      <button className="btn btn-cta" disabled={st.busy}>{st.busy ? "Redirecting…" : "Continue to secure payment"}</button>
    </form>
  );
}
