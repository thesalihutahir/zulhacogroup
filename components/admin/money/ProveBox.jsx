"use client";
import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { Button } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import { Field, PasswordInput } from "@/components/ui/forms";

/** The CEO or CFO sends or refunds money alone: their password again.
 *  `onDone({ idToken })` sends it; what it throws is shown here. */
export default function ProveBox({ open, title, text, email, action = "Send now", onClose, onDone }) {
  const [pw, setPw] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const ready = pw.length > 0;
  const close = () => {
    if (busy) return;
    setPw("");
    setError("");
    onClose();
  };
  const go = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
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
      await onDone({ idToken });
      setPw(""); // the box may be used again on the same page
    } catch (e) {
      setError(e.message);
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
            {action}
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
        <Field label="Your password" error={error}>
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
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
