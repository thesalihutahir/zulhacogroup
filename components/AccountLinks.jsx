"use client";
import { useEffect, useRef, useState } from "react";
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { shake } from "@/lib/motion";
import { Button, Icon } from "@/components/ui/core";
import { Field, PasswordInput } from "@/components/ui/forms";

// The pages our account emails open: choose a password (customers and staff) and confirm an email address.
const MIN = 8;
const GONE = ["auth/invalid-action-code", "auth/expired-action-code", "auth/argument-error", "auth/user-not-found"];
const why = (e) =>
  GONE.includes(e?.code)
    ? "gone"
    : e?.code === "auth/user-disabled"
      ? "This account is switched off. Please contact us."
      : e?.code === "auth/network-request-failed"
        ? "No connection. Check your internet and try again."
        : e?.code === "auth/weak-password" || e?.code === "auth/password-does-not-meet-requirements"
          ? "Choose a stronger password."
          : "Something went wrong. Please try again.";

function Result({ good, title, children, href, action }) {
  return (
    <div className="hero-in w-full rounded-card bg-card p-8 text-center shadow-sm" role="status">
      <span
        className={`mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full ${good ? "done-mark bg-success-bg text-success-fg" : "bg-tint text-mark"}`}
      >
        <Icon name={good ? "check" : "lock"} size={28} />
      </span>
      <h1 className="mb-2 !text-[26px] !font-bold !leading-tight !tracking-[-0.035em]">{title}</h1>
      <p className="mb-6 text-muted">{children}</p>
      <Button href={href} className="w-full">
        {action}
      </Button>
    </div>
  );
}
const Waiting = ({ children }) => (
  <div className="w-full rounded-card bg-card p-8 text-center text-muted shadow-sm" role="status">
    {children}
  </div>
);
const Retry = ({ text }) => (
  <div className="w-full space-y-5 rounded-card bg-card p-8 text-center shadow-sm">
    <p role="alert">{text}</p>
    <Button variant="outline" onClick={() => window.location.reload()}>
      Try again
    </Button>
  </div>
);

/** Choose a password. `first`: the person never had one. `signIn` and `again`: where to go after, and for a new link. */
export function SetPassword({ code, first = false, signIn, again }) {
  const [email, setEmail] = useState(""),
    [step, setStep] = useState("checking"), // checking | form | done | gone | (words)
    [a, setA] = useState(""),
    [b, setB] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    form = useRef(null);
  useEffect(() => {
    if (!code) return setStep("gone");
    // Only looks at the link, so opening it twice does no harm.
    (async () => verifyPasswordResetCode(fbAuth(), code))()
      .then((e) => {
        setEmail(e);
        setStep("form");
      })
      .catch((e) => setStep(why(e)));
  }, [code]);
  async function save(e) {
    e.preventDefault();
    const no =
      a.length < MIN ? `Use at least ${MIN} characters.` : a !== b ? "The two passwords are not the same." : "";
    setError(no);
    if (no) return shake(form.current);
    setBusy(true);
    try {
      await confirmPasswordReset(fbAuth(), code, a);
      setStep("done");
    } catch (x) {
      const w = why(x);
      if (w === "gone") setStep("gone");
      else {
        setError(w);
        shake(form.current);
      }
    }
    setBusy(false);
  }
  if (step === "checking") return <Waiting>Checking your link…</Waiting>;
  if (step === "gone")
    return (
      <Result
        title="This link no longer works"
        href={again}
        action={again === signIn ? "Go to sign in" : "Get a new link"}
      >
        {again === signIn
          ? "It was used already, or too much time has passed. Press Forgot password on the next page for a new one."
          : "It was used already, or too much time has passed. You can ask for a new one now."}
      </Result>
    );
  if (step === "done")
    return (
      <Result good title="Your password is saved" href={signIn} action="Sign in">
        You can sign in with it now.
      </Result>
    );
  if (step !== "form") return <Retry text={step} />;
  return (
    <form ref={form} onSubmit={save} className="hero-in w-full space-y-5 rounded-card bg-card p-6 shadow-sm sm:p-8">
      <div>
        <h1 className="mb-1 !text-[28px] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          {first ? "Set your password" : "Choose a new password"}
        </h1>
        <p className="break-words text-sm text-muted">For {email}</p>
      </div>
      {/* Lets password managers save it under the right address. */}
      <input type="email" name="email" value={email} readOnly hidden autoComplete="username" />
      <Field label="New password" hint={`At least ${MIN} characters`}>
        {(p) => (
          <PasswordInput
            {...p}
            required
            autoFocus
            value={a}
            onChange={(e) => setA(e.target.value)}
            autoComplete="new-password"
          />
        )}
      </Field>
      <Field label="Type it again">
        {(p) => (
          <PasswordInput {...p} required value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" />
        )}
      </Field>
      {error && (
        <p role="alert" className="text-sm text-danger-fg">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy}>
        Save password
      </Button>
    </form>
  );
}

/** Confirms the address as soon as it opens. */
export function ConfirmEmail({ code, signIn }) {
  const [step, setStep] = useState("checking"),
    ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; // the link works once
    ran.current = true;
    if (!code) return setStep("gone");
    (async () => applyActionCode(fbAuth(), code))()
      .then(() => setStep("done"))
      .catch((e) => setStep(why(e)));
  }, [code]);
  if (step === "checking") return <Waiting>Confirming your email…</Waiting>;
  if (step === "done")
    return (
      <Result good title="Your email is confirmed" href={signIn} action="Sign in">
        Your account is ready.
      </Result>
    );
  if (step === "gone")
    return (
      <Result title="This link no longer works" href={signIn} action="Go to sign in">
        If you have confirmed your email already, just sign in. If not, sign in and we will send you a new link.
      </Result>
    );
  return <Retry text={step} />;
}
