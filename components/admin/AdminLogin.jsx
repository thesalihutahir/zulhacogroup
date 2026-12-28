"use client";
import { useRef, useState } from "react";
import { shake } from "@/lib/motion";
import { useRouter } from "@/lib/navigation";
import { signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { post } from "@/lib/api-client";
import { emailLink } from "@/lib/email-link";
import { mainUrl } from "@/lib/core/division-address.js";
import { Button } from "@/components/ui/core";
import { Field, TextInput, PasswordInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

export default function AdminLogin() {
  const router = useRouter(),
    toast = useToast();
  const [s, setS] = useState({ email: "", password: "" }),
    [busy, setBusy] = useState(false),
    form = useRef(null);
  async function go(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      const c = await signInWithEmailAndPassword(fbAuth("staff"), s.email, s.password);
      const r = await post("/api/session", { idToken: await c.user.getIdToken(), kind: "staff" });
      router.replace(r.mfa === "pending" ? "/admin/2fa" : "/admin");
      router.refresh();
    } catch (x) {
      try {
        await signOut(fbAuth("staff"));
      } catch {}
      toast.error(/staff|disabled/i.test(x.message) ? x.message : "Email or password is incorrect.");
      setBusy(false);
      shake(form.current);
    }
  }
  async function reset() {
    if (!s.email) return toast.info("Enter your email first.");
    try {
      await emailLink("reset", { email: s.email, staff: true }, () =>
        sendPasswordResetEmail(fbAuth("staff"), s.email, {
          url: new URL(mainUrl("/admin/login"), window.location.origin).href, // the main address, which Firebase knows
        })
      );
    } catch (e) {
      if (e.status === 429) return toast.error(e.message);
    }
    toast.success("If that account exists, a reset email was sent.");
  }
  return (
    <form
      ref={form}
      onSubmit={go}
      className="hero-in w-full max-w-sm space-y-5 rounded-card bg-card p-6 shadow-md sm:p-8"
    >
      <div>
        <h1 className="mb-1 !text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Staff sign in
        </h1>
        <p className="text-sm text-muted">Zulhaco Group admin</p>
      </div>
      <Field label="Email">
        {(p) => (
          <TextInput
            {...p}
            type="email"
            required
            value={s.email}
            onChange={(e) => setS({ ...s, email: e.target.value })}
            autoComplete="username"
          />
        )}
      </Field>
      <Field label="Password">
        {(p) => (
          <PasswordInput
            {...p}
            required
            value={s.password}
            onChange={(e) => setS({ ...s, password: e.target.value })}
            autoComplete="current-password"
          />
        )}
      </Field>
      <Button loading={busy} onClick={go} className="w-full">
        Sign in
      </Button>
      <button type="button" className="text-sm text-link underline" onClick={reset}>
        Forgot password?
      </button>
    </form>
  );
}
