"use client";
import { isAdminPage } from "@/lib/core/division-address.js";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Icon, Button } from "./core";
import { Modal } from "./overlay";
import { Field } from "./forms";
import { play } from "@/lib/sound";

const Ctx = createContext(null);
export const useToast = () => useContext(Ctx).toast;
export const useDialogs = () => useContext(Ctx).dialogs;

const TONE = {
  success: ["success", "text-success-fg"],
  error: ["error", "text-danger-fg"],
  info: ["info", "text-info-fg"],
  warning: ["alert", "text-warning-fg"],
};

function ToastItem({ t, onClose }) {
  const [paused, setPaused] = useState(false),
    [leaving, setLeaving] = useState(false),
    done = useRef(onClose);
  done.current = onClose;
  useEffect(() => {
    if (leaving) {
      const id = setTimeout(() => done.current(), 170);
      return () => clearTimeout(id);
    }
    if (paused || !t.duration) return;
    const id = setTimeout(() => setLeaving(true), t.duration);
    return () => clearTimeout(id);
  }, [paused, leaving, t.duration]);
  const [icon, color] = TONE[t.tone] || TONE.info;
  return (
    <div
      role={t.tone === "error" ? "alert" : "status"}
      data-leaving={leaving || undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto flex w-full animate-toast-in items-start gap-3 rounded-row bg-card p-4 text-fg shadow-lg sm:w-[22rem]"
    >
      <Icon name={icon} size={22} className={`mt-0.5 ${color}`} />
      <div className="min-w-0 flex-1">
        {t.title && <p className="text-base">{t.title}</p>}
        <p className={`text-sm ${t.title ? "text-muted" : ""}`}>{t.message}</p>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setLeaving(true)}
        className="-mr-1 -mt-1 grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-panel"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);
  const remove = useCallback((id) => setToasts((p) => p.filter((x) => x.id !== id)), []);
  const push = useCallback((tone, message, o = {}) => {
    const id = ++idRef.current;
    if (tone === "success" || tone === "error") play(tone, { voice: isAdminPage(location.href) ? "admin" : "site" });
    setToasts((p) => [
      ...p.slice(-3),
      { id, tone, message, title: o.title, duration: o.duration ?? (tone === "error" ? 7000 : 4000) },
    ]);
    return id;
  }, []);
  const toast = useRef({
    success: (m, o) => push("success", m, o),
    error: (m, o) => push("error", m, o),
    info: (m, o) => push("info", m, o),
    warning: (m, o) => push("warning", m, o),
  }).current;

  const [dlg, setDlg] = useState(null);
  const ask = useCallback((kind, opts) => new Promise((resolve) => setDlg({ kind, opts, resolve })), []);
  const dialogs = useRef({
    confirm: (o) => ask("confirm", o),
    prompt: (o) => ask("prompt", o),
    alert: (o) => ask("alert", o),
  }).current;
  const [text, setText] = useState("");
  useEffect(() => {
    if (dlg?.kind === "prompt") setText(dlg.opts.defaultValue || "");
  }, [dlg]);
  const done = (v) => {
    dlg?.resolve(v);
    setDlg(null);
  };
  const o = dlg?.opts || {};

  return (
    <Ctx.Provider value={{ toast, dialogs }}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 top-3 z-[70] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:items-end safe-t"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} t={t} onClose={() => remove(t.id)} />
        ))}
      </div>
      <Modal
        open={!!dlg}
        onClose={() => done(dlg?.kind === "confirm" ? false : null)}
        title={o.title}
        size="sm"
        dismissible={dlg?.kind !== "alert" || true}
        footer={
          dlg && (
            <>
              {dlg.kind !== "alert" && (
                <Button variant="outline" size="sm" onClick={() => done(dlg.kind === "confirm" ? false : null)}>
                  {o.cancelLabel || "Cancel"}
                </Button>
              )}
              <Button
                variant={o.danger ? "danger" : "primary"}
                size="sm"
                data-autofocus
                onClick={() => done(dlg.kind === "confirm" ? true : dlg.kind === "alert" ? true : text)}
              >
                {o.confirmLabel || (dlg.kind === "alert" ? "OK" : "Confirm")}
              </Button>
            </>
          )
        }
      >
        {o.message && <p className="text-muted">{o.message}</p>}
        {dlg?.kind === "prompt" && (
          <div className="mt-3">
            <Field label={o.label}>
              {(p) =>
                o.multiline ? (
                  <textarea
                    {...p}
                    className="input"
                    rows={3}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={o.placeholder}
                  />
                ) : (
                  <input
                    {...p}
                    className="input"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={o.placeholder}
                    onKeyDown={(e) => e.key === "Enter" && done(text)}
                  />
                )
              }
            </Field>
          </div>
        )}
      </Modal>
    </Ctx.Provider>
  );
}
