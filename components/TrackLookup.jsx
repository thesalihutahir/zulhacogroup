"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";

export default function TrackLookup() {
  const [s, setS] = useState({ ref: "", email: "" });
  const [st, setSt] = useState({ busy: false, msg: "", err: "" });
  async function go(e) {
    e.preventDefault(); setSt({ busy: true, msg: "", err: "" });
    try { await post("/api/track", s); setSt({ busy: false, err: "", msg: "If those details match a request, we have emailed a secure tracking link to that address." }); }
    catch (x) { setSt({ busy: false, msg: "", err: x.message }); }
  }
  return (
    <form onSubmit={go} className="card max-w-md space-y-4">
      <div><label className="field-label" htmlFor="tr">Reference number</label><input id="tr" className="input" required placeholder="ZG-PR-2026-0001" value={s.ref} onChange={(e) => setS({ ...s, ref: e.target.value })} /></div>
      <div><label className="field-label" htmlFor="te">Email used on the request</label><input id="te" type="email" className="input" required value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} /></div>
      {st.msg && <p className="text-emerald-800">{st.msg}</p>}{st.err && <p role="alert" className="text-red-700">{st.err}</p>}
      <button className="btn btn-cta" disabled={st.busy}>{st.busy ? "Sending…" : "Email me my tracking link"}</button>
    </form>
  );
}
