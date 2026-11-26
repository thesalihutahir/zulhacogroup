"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { post } from "@/lib/api-client";

export function AccountLogin() {
  const [email, setEmail] = useState(""); const [st, setSt] = useState({ busy: false, err: "", ok: false });
  async function go(e) {
    e.preventDefault(); setSt({ busy: true, err: "", ok: false });
    try {
      await sendSignInLinkToEmail(fbAuth(), email, { url: `${window.location.origin}/account/verify`, handleCodeInApp: true });
      localStorage.setItem("zg_email", email); setSt({ busy: false, err: "", ok: true });
    } catch { setSt({ busy: false, err: "Could not send the link. Check the email address and try again.", ok: false }); }
  }
  return (
    <form onSubmit={go} className="card max-w-md space-y-4">
      <p className="text-slate">Enter your email and we will send you a one-time sign-in link. No password needed.</p>
      <div><label className="field-label" htmlFor="ae">Email</label><input id="ae" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
      {st.ok && <p className="text-emerald-800">Check your inbox for the sign-in link.</p>}{st.err && <p role="alert" className="text-red-700">{st.err}</p>}
      <button className="btn btn-cta" disabled={st.busy}>{st.busy ? "Sending…" : "Email me a sign-in link"}</button>
    </form>
  );
}

export function AccountVerify() {
  const router = useRouter(); const [msg, setMsg] = useState("Signing you in…"); const [ask, setAsk] = useState(false); const [email, setEmail] = useState("");
  async function finish(addr) {
    try {
      const cred = await signInWithEmailLink(fbAuth(), addr, window.location.href);
      await post("/api/session", { idToken: await cred.user.getIdToken(), kind: "customer" });
      localStorage.removeItem("zg_email"); router.replace("/account");
    } catch { setMsg("This sign-in link is invalid or has expired. Please request a new one."); setAsk(false); }
  }
  useEffect(() => {
    if (!isSignInWithEmailLink(fbAuth(), window.location.href)) { setMsg("This is not a valid sign-in link."); return; }
    const saved = localStorage.getItem("zg_email");
    if (saved) finish(saved); else { setAsk(true); setMsg("Confirm your email to finish signing in."); }
  }, []); // eslint-disable-line
  return (
    <div className="card max-w-md space-y-4"><p>{msg}</p>
      {ask && <form onSubmit={(e) => { e.preventDefault(); finish(email); }} className="space-y-3"><input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /><button className="btn btn-cta">Continue</button></form>}
    </div>
  );
}

export function SignOutButton({ to = "/" }) {
  const router = useRouter();
  return <button className="btn btn-sm" onClick={async () => { await fetch("/api/session", { method: "DELETE" }); try { await signOut(fbAuth()); } catch {} router.replace(to); router.refresh(); }}>Sign out</button>;
}
