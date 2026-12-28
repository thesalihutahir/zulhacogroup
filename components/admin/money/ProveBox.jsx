"use client";
import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { Button } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import { Field, PasswordInput, TextInput } from "@/components/ui/forms";

/** The CEO or CFO sends money alone: their password again, and the code from their authenticator app.
 *  `onDone({ idToken, code })` sends it; what it throws is shown here. */
export default function ProveBox({ open, title, text, email, onClose, onDone }) {
  const [pw, setPw] = useState(""),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState({});
  const ready = pw.length > 0 && code.length === 6;
  const close = () => {
    if (busy) return;
    setPw("");
    setCode("");
    setError({});
    onClose();
  };
  const go = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setError({});
    try {
      let idToken;
      try {
        idToken = await (await signInWithEmailAndPassword(fbAuth("staff"), email, pw)).user.getIdToken(true);
      } catch (e) {
        throw Object.assign(
          new Error(
            e.code === "auth/network-request-failed"
              ? "No connection. Nothing was sent."
              : e.code === "auth/too-many-requests"
                ? "Too many tries. Wait a few minutes."
                : "That password is not right."
          ),
          { code: "bad_password" }
        );
      }
      await onDone({ idToken, code });
    } catch (e) {
      setError({ [e.code === "bad_password" ? "pw" : "code"]: e.message });
    }
    setBusy(false);
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" className="flex-1" disabled={busy} onClick={close}>
            Not now
          </Button>
          <Button className="flex-[1.25] whitespace-nowrap !px-3" loading={busy} disabled={busy || !ready} onClick={go}>
            Send now
          </Button>
        </>
      }
    >
      <form
        className="soft-fields space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <p>{text}</p>
        <Field label="Your password" error={error.pw}>
          {(f) => (
            <PasswordInput
              {...f}
              autoFocus
              autoComplete="current-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
          )}
        </Field>
        <Field label="Code from your authenticator app" error={error.code}>
          {(f) => (
            <TextInput
              {...f}
              inputMode="numeric"
              autoComplete="one-time-code"
              className="!text-2xl font-bold tracking-[0.3em] tabular-nums"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
