"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signOut,
} from "firebase/auth";
import { mainUrl } from "@/lib/core/division-address.js";
import { fbAuth } from "@/lib/firebase-client";
import { post } from "@/lib/api-client";
import { emailLink } from "@/lib/email-link";
import { readNote, writeNote } from "@/lib/shared-note";
import { rememberSignedIn } from "@/lib/signed-in";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput, PasswordInput } from "@/components/ui/forms";
import { useDialogs, useToast } from "@/components/ui/feedback";

const safeNext = (n) =>
  typeof n === "string" && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/admin") ? n : "/account";
const MSG = {
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/wrong-password": "Email or password is incorrect.",
  "auth/user-not-found": "Email or password is incorrect.",
  "auth/email-already-in-use":
    "An account with this email already exists. Sign in instead (or use Google if you signed up with Google).",
  "auth/weak-password": "Choose a stronger password: at least 8 characters.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes or reset your password.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/account-exists-with-different-credential":
    "This email already has an account with a password. Sign in with your password.",
  "auth/user-disabled": "This account has been disabled. Please contact us.",
};
const say = (e, fallback = "Something went wrong. Please try again.") =>
  MSG[e?.code] || e?.message?.replace(/^Firebase: /, "") || fallback;

/** Turn a signed-in Firebase user into a site session, saving any details given at sign-up. */
async function startSession(user) {
  let profile = null;
  try {
    profile = JSON.parse(localStorage.getItem("zg_signup") || "null");
  } catch {}
  await post("/api/session", {
    idToken: await user.getIdToken(true),
    kind: "customer",
    profile: profile?.email === user.email?.toLowerCase() ? profile : null,
  });
  try {
    localStorage.removeItem("zg_signup");
  } catch {}
  rememberSignedIn(true);
}

/** Google sign-in from another form (the request form). Returns the signed-in user, or null when the customer closed
 *  Google's window or was sent to Google's own page (googleBack picks it up on return). */
export async function googleSignIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    const r = await signInWithPopup(fbAuth(), provider);
    await startSession(r.user);
    return r.user;
  } catch (e) {
    if (e?.code === "auth/popup-closed-by-user" || e?.code === "auth/cancelled-popup-request") return null;
    if (e?.code !== "auth/popup-blocked" && e?.code !== "auth/operation-not-supported-in-this-environment") throw e;
    await signInWithRedirect(fbAuth(), provider);
    return null;
  }
}
/** The user coming back from Google's own page, or null. */
export async function googleBack() {
  let auth;
  try {
    auth = fbAuth();
  } catch {
    return null; // sign-in is not configured here
  }
  const r = await getRedirectResult(auth);
  if (!r?.user) return null;
  await startSession(r.user);
  return r.user;
}
export const sayAuth = (e) => say(e);

/** Sends a link that signs this address in without a password, then opens `next`. True when it was sent. */
export async function sendSignInLink(email, next) {
  try {
    await emailLink("signin", { email }, () =>
      sendSignInLinkToEmail(fbAuth(), email, {
        // The account is on the main address, also when the request form was a division's.
        url: new URL(mainUrl("/account/verify"), window.location.origin).href,
        handleCodeInApp: true,
      })
    );
    writeNote("zg_email", email, 1);
    writeNote("zg_next", safeNext(next), 1);
    return true;
  } catch (e) {
    console.error("sign-in link", e?.code || e);
    return false;
  }
}
export const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
    />
  </svg>
);

/**
 * Customer sign-in and sign-up: Google, or email and password. Email accounts must confirm their address before
 * they can see records or request quotes, because records are matched to the email.
 */
export function AccountLogin({ next, intro, verified = false, startWith = "signin" }) {
  const router = useRouter(),
    toast = useToast();
  const [mode, setMode] = useState(startWith),
    [busy, setBusy] = useState(false),
    [state, setState] = useState(null);
  const [f, setF] = useState({ name: "", phone: "", email: "", password: "" });
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const go = () => {
    router.replace(safeNext(next));
    router.refresh();
  };

  // Coming back from Google's redirect (used only when a popup is blocked).
  useEffect(() => {
    let auth;
    try {
      auth = fbAuth();
    } catch {
      return;
    } // sign-in not configured (e.g. missing Firebase keys)
    getRedirectResult(auth)
      .then(async (r) => {
        if (r?.user) {
          setBusy(true);
          try {
            await startSession(r.user);
            go();
          } catch (e) {
            toast.error(e.message);
            setBusy(false);
          }
        }
      })
      .catch(() => {});
  }, []); // eslint-disable-line

  async function google() {
    setBusy(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      const r = await signInWithPopup(fbAuth(), provider);
      await startSession(r.user);
      go();
    } catch (e) {
      if (e?.code === "auth/popup-blocked" || e?.code === "auth/operation-not-supported-in-this-environment") {
        try {
          sessionStorage.setItem("zg_next", safeNext(next));
        } catch {}
        await signInWithRedirect(fbAuth(), provider);
        return;
      }
      if (e?.code !== "auth/popup-closed-by-user" && e?.code !== "auth/cancelled-popup-request") toast.error(say(e));
      setBusy(false);
    }
  }
  async function link() {
    const email = f.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error("Type your email address first.");
    setBusy(true);
    const ok = await sendSignInLink(email, safeNext(next));
    setBusy(false);
    if (ok) setState({ kind: "link", email });
    else toast.error("We could not send the link. Use Google or your password, or try again later.");
  }
  const confirmLink = async (user, back) =>
    emailLink("confirm", { idToken: await user.getIdToken(true), next: safeNext(next) }, () =>
      sendEmailVerification(user, { url: back })
    );
  async function submit(e) {
    e?.preventDefault();
    setBusy(true);
    const email = f.email.trim().toLowerCase(),
      back = `${window.location.origin}/account/login?verified=1&next=${encodeURIComponent(safeNext(next))}`;
    try {
      if (mode === "reset") {
        await emailLink("reset", { email, next: safeNext(next) }, () =>
          sendPasswordResetEmail(fbAuth(), email, {
            url: `${window.location.origin}/account/login?next=${encodeURIComponent(safeNext(next))}`,
          })
        );
        setState({ kind: "reset", email });
        setBusy(false);
        return;
      }
      if (mode === "signup") {
        if (f.name.trim().length < 2) throw { message: "Enter your full name." };
        if (f.password.length < 8) throw { code: "auth/weak-password" };
        const c = await createUserWithEmailAndPassword(fbAuth(), email, f.password);
        await updateProfile(c.user, { displayName: f.name.trim() });
        localStorage.setItem("zg_signup", JSON.stringify({ email, name: f.name.trim(), phone: f.phone.trim() }));
        await confirmLink(c.user, back);
        await signOut(fbAuth());
        setState({ kind: "verify", email });
        setBusy(false);
        return;
      }
      const c = await signInWithEmailAndPassword(fbAuth(), email, f.password);
      if (!c.user.emailVerified) {
        await confirmLink(c.user, back).catch(() => {});
        await signOut(fbAuth());
        setState({ kind: "verify", email, again: true });
        setBusy(false);
        return;
      }
      await startSession(c.user);
      go();
    } catch (x) {
      toast.error(say(x));
      setBusy(false);
    }
  }

  if (state)
    return (
      <div className="max-w-md animate-scale-in rounded-card bg-card p-8 text-center shadow-sm">
        <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="mail" size={28} />
        </span>
        <h2 className="mb-2 !text-xl !font-semibold">
          {state.kind === "verify" ? "Confirm your email" : "Check your inbox"}
        </h2>
        <p className="mb-6 text-muted">
          {state.kind === "link" ? (
            <>
              We sent a sign-in link to <strong className="text-fg">{state.email}</strong>. Open it on this device.
            </>
          ) : state.kind === "reset" ? (
            <>
              If an account exists for <strong className="text-fg">{state.email}</strong>, we sent a link to set a new
              password.
            </>
          ) : (
            <>
              {state.again
                ? "Your email is not confirmed yet. We sent a new link to "
                : "We sent a confirmation link to "}
              <strong className="text-fg">{state.email}</strong>. Open it, then sign in with your password.
            </>
          )}
        </p>
        <Button
          variant="outline"
          onClick={() => {
            setState(null);
            setMode("signin");
          }}
        >
          Back to sign in
        </Button>
        {state.kind === "verify" && (
          <p className="mt-4 text-xs text-muted">
            No email after a few minutes? Check spam, or sign in again to get a new link.
          </p>
        )}
      </div>
    );

  const title = { signin: "Sign in", signup: "Create your account", reset: "Reset your password" }[mode];
  return (
    <div className="max-w-md space-y-5 rounded-card bg-card p-6 shadow-sm sm:p-8">
      {verified && (
        <p className="flex items-center gap-2 rounded-xl bg-success-bg p-3 text-sm text-success-fg" role="status">
          <Icon name="success" size={18} />
          Email confirmed. Sign in to continue.
        </p>
      )}
      {intro && <p className="text-muted">{intro}</p>}
      {mode !== "reset" && (
        <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-full bg-panel p-1">
          {[
            ["signin", "Sign in"],
            ["signup", "Create account"],
          ].map(([m, l]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-[40px] rounded-full text-sm font-semibold transition ${mode === m ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg"}`}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      {mode === "reset" && <h2 className="!text-xl">{title}</h2>}
      {mode !== "reset" && (
        <>
          <button
            type="button"
            onClick={google}
            disabled={busy}
            className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-line bg-card font-semibold text-fg transition hover:bg-panel disabled:opacity-60"
          >
            <GoogleMark />
            Continue with Google
          </button>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" />
            or with email
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === "signup" && (
          <>
            <Field label="Full name" required>
              {(p) => (
                <TextInput
                  {...p}
                  name="name"
                  autoComplete="name"
                  value={f.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              )}
            </Field>
            <Field label="Phone number" hint="So we can call you about your order.">
              {(p) => (
                <TextInput
                  {...p}
                  name="tel"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={f.phone}
                  onChange={(e) => set("phone", e.target.value)}
                />
              )}
            </Field>
          </>
        )}
        <Field label="Email" required>
          {(p) => (
            <TextInput
              {...p}
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              value={f.email}
              onChange={(e) => set("email", e.target.value)}
            />
          )}
        </Field>
        {mode !== "reset" && (
          <Field label="Password" required hint={mode === "signup" ? "At least 8 characters." : undefined}>
            {(p) => (
              <PasswordInput
                {...p}
                name="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={f.password}
                onChange={(e) => set("password", e.target.value)}
              />
            )}
          </Field>
        )}
        <Button type="submit" loading={busy} className="w-full">
          {mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
        </Button>
      </form>
      {mode === "signin" && (
        <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={link}>
          Email me a sign-in link
        </Button>
      )}
      <p className="text-center text-sm">
        {mode === "signin" && (
          <button type="button" className="font-medium text-link underline" onClick={() => setMode("reset")}>
            Forgot your password?
          </button>
        )}
        {mode === "reset" && (
          <button type="button" className="font-medium text-link underline" onClick={() => setMode("signin")}>
            Back to sign in
          </button>
        )}
        {mode === "signup" && (
          <span className="text-xs text-muted">
            By creating an account you agree to our <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>
            .
          </span>
        )}
      </p>
    </div>
  );
}

/** Opens the one-time link from an email: it proves the address and signs them in without a password. */
export function AccountVerify() {
  const router = useRouter();
  const [msg, setMsg] = useState("Signing you in…"),
    [ask, setAsk] = useState(false),
    [email, setEmail] = useState(""),
    [failed, setFailed] = useState(false);
  async function finish(addr) {
    try {
      const cred = await signInWithEmailLink(fbAuth(), addr, window.location.href);
      await startSession(cred.user);
      const to = safeNext(readNote("zg_next"));
      writeNote("zg_email", null);
      writeNote("zg_next", null);
      router.replace(to);
      router.refresh();
    } catch {
      setMsg("This sign-in link is invalid or has expired.");
      setAsk(false);
      setFailed(true);
    }
  }
  useEffect(() => {
    if (!isSignInWithEmailLink(fbAuth(), window.location.href)) {
      setMsg("This is not a valid sign-in link.");
      setFailed(true);
      return;
    }
    const saved = readNote("zg_email");
    if (saved) finish(saved);
    else {
      setAsk(true);
      setMsg("Confirm your email to finish signing in.");
    }
  }, []); // eslint-disable-line
  return (
    <div className="max-w-md space-y-4 rounded-card bg-card p-8 shadow-sm">
      <p>{msg}</p>
      {ask && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            finish(email);
          }}
          className="space-y-4"
        >
          <Field label="Email">
            {(p) => (
              <TextInput
                {...p}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            )}
          </Field>
          <Button type="submit" className="w-full">
            Continue
          </Button>
        </form>
      )}
      {failed && (
        <Button href="/account/login" variant="outline">
          Go to sign in
        </Button>
      )}
    </div>
  );
}

/** Ends every session of this account, on this device and any other (a lost phone, a shared computer). */
export function SignOutEverywhere() {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs(),
    [busy, setBusy] = useState(false);
  async function go() {
    const sure = await dialogs.confirm({
      title: "Sign out on all devices?",
      message: "You will need to sign in again on every phone and computer, this one too.",
      confirmLabel: "Sign out everywhere",
      cancelLabel: "Stay signed in",
    });
    if (!sure) return;
    setBusy(true);
    try {
      const r = await fetch("/api/account/signout-all", { method: "POST" });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Could not sign out.");
      try {
        await signOut(fbAuth());
      } catch {}
      rememberSignedIn(false);
      router.replace("/account/login");
      router.refresh();
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  }
  return (
    <Button variant="outline" size="sm" icon="logout" loading={busy} onClick={go}>
      Sign out on all devices
    </Button>
  );
}

/** Sign-in method panel on the profile page: change password by email link, or note that Google handles it. */
export function SignInMethod({ email, provider }) {
  if (provider === "google.com")
    return (
      <p className="text-sm text-muted">
        You sign in with Google ({email}). Your password and security are managed in your Google account.
      </p>
    );
  return <ChangePassword email={email} />;
}

/** Sends a link to set a new password. `staff`: for the admin sign-in instead of a customer's account. */
export function ChangePassword({ email, staff = false }) {
  const toast = useToast(),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await emailLink("reset", { email, staff }, () =>
        sendPasswordResetEmail(fbAuth(staff ? "staff" : undefined), email, {
          // Always the main address, which Firebase knows; the staff sign-in page leads on to the admin's own.
          url: new URL(mainUrl(staff ? "/admin/login" : "/account/login"), window.location.origin).href,
        })
      );
      setSent(true);
    } catch (e) {
      toast.error(say(e));
    }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">
        {sent ? `We sent a link to ${email} to set a new password.` : "You sign in with your email and password."}
      </p>
      {!sent && (
        <Button size="sm" variant="soft" loading={busy} onClick={send}>
          Change password
        </Button>
      )}
    </div>
  );
}
