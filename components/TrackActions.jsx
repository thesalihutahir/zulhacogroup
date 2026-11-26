"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";

export default function TrackActions({ refCode, k, quoteId, proofWaiting }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [st, setSt] = useState({ busy: false, err: "", ok: "" });
  async function act(action, extra = {}) {
    setSt({ busy: true, err: "", ok: "" });
    try { await post("/api/public/action", { ref: refCode, k, action, ...extra }); setSt({ busy: false, err: "", ok: "Done." }); setMsg(""); router.refresh(); }
    catch (e) { setSt({ busy: false, err: e.message, ok: "" }); }
  }
  return (
    <div className="space-y-4">
      {quoteId && (
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-cta" disabled={st.busy} onClick={() => act("accept_quote", { quoteId })}>Accept this quote</button>
          <button className="btn" disabled={st.busy} onClick={() => confirm("Decline this quote?") && act("reject_quote", { quoteId })}>Decline</button>
        </div>
      )}
      {proofWaiting && (
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-cta" disabled={st.busy} onClick={() => act("approve_proof")}>Approve proof</button>
          <button className="btn" disabled={st.busy || !msg.trim()} onClick={() => act("request_changes", { message: msg })} title="Type what should change in the box below first">Request changes</button>
        </div>
      )}
      <div><label className="field-label" htmlFor="tm">Send us a message{proofWaiting ? " (describe changes here to request them)" : ""}</label>
        <textarea id="tm" className="input" rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} /></div>
      <button className="btn btn-sm" disabled={st.busy || !msg.trim()} onClick={() => act("message", { message: msg })}>Send message</button>
      {st.err && <p role="alert" className="text-red-700">{st.err}</p>}{st.ok && <p className="text-emerald-800">{st.ok}</p>}
    </div>
  );
}
