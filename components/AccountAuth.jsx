"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

export function AccountLogin() {
  const toast = useToast();
  const [email, setEmail] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  async function go(e) {
    e?.preventDefault(); setBusy(true);
    try { await sendSignInLinkToEmail(fbAuth(), email, { url: `${window.location.origin}/account/verify`, handleCodeInApp: true }); localStorage.setItem("zg_email", email); setSent(true); }
    catch { toast.error("Could not send the link. Check the email address and try again."); }
    setBusy(false);
  }
  if (sent) return (<div className="max-w-md animate-scale-in rounded-3xl bg-card p-8 text-center shadow-sm ring-1 ring-line"><span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-success-bg text-success-fg"><Icon name="mail" size={28} /></span><h2 className="mb-2 !text-2xl">Check your inbox</h2><p className="text-muted">We sent a one-time sign-in link to <strong className="text-fg">{email}</strong>. Open it on this device.</p></div>);
  return (
    <form onSubmit={go} className="max-w-md space-y-5 rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line sm:p-8">
      <p className="text-muted">Enter your email and we will send you a one-time sign-in link. No password needed.</p>
      <Field label="Email" required>{(p) => <TextInput {...p} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />}</Field>
      <Button loading={busy} onClick={go} icon="arrow" className="w-full">Email me a sign-in link</Button>
    </form>
  );
}

export function AccountVerify() {
  const router = useRouter();
  const [msg, setMsg] = useState("Signing you in…"), [ask, setAsk] = useState(false), [email, setEmail] = useState(""), [failed, setFailed] = useState(false);
  async function finish(addr) {
    try {
      const cred = await signInWithEmailLink(fbAuth(), addr, window.location.href);
      await post("/api/session", { idToken: await cred.user.getIdToken(), kind: "customer" });
      localStorage.removeItem("zg_email"); router.replace("/account");
    } catch { setMsg("This sign-in link is invalid or has expired."); setAsk(false); setFailed(true); }
  }
  useEffect(() => {
    if (!isSignInWithEmailLink(fbAuth(), window.location.href)) { setMsg("This is not a valid sign-in link."); setFailed(true); return; }
    const saved = localStorage.getItem("zg_email");
    if (saved) finish(saved); else { setAsk(true); setMsg("Confirm your email to finish signing in."); }
  }, []); // eslint-disable-line
  return (
    <div className="max-w-md space-y-4 rounded-3xl bg-card p-8 shadow-sm ring-1 ring-line"><p>{msg}</p>
      {ask && <form onSubmit={(e) => { e.preventDefault(); finish(email); }} className="space-y-4"><Field label="Email">{(p) => <TextInput {...p} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />}</Field><Button className="w-full" onClick={() => finish(email)}>Continue</Button></form>}
      {failed && <Button href="/account/login" variant="outline">Request a new link</Button>}
    </div>
  );
}

export function SignOutButton({ to = "/" }) {
  const router = useRouter();
  return <Button variant="outline" size="sm" icon="logout" onClick={async () => { await fetch("/api/session", { method: "DELETE" }); try { await signOut(fbAuth()); } catch {} router.replace(to); router.refresh(); }}>Sign out</Button>;
}
