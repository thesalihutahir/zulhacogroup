"use client";
import { Button } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import { Field, TextInput } from "@/components/ui/forms";

/** Asks for a one-time code before money moves. */
export default function CodeBox({ open, title, text, label, action, code, setCode, error, busy, onClose, onDone }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Not now
          </Button>
          <Button
            className="flex-[1.25] whitespace-nowrap !px-3"
            loading={busy}
            disabled={busy || code.length < 4}
            onClick={onDone}
          >
            {action}
          </Button>
        </>
      }
    >
      <form
        className="soft-fields space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && code.length >= 4) onDone();
        }}
      >
        <p>{text}</p>
        <Field label={label} error={error}>
          {(f) => (
            <TextInput
              {...f}
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              className="!text-2xl font-bold tracking-[0.3em] tabular-nums"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}
