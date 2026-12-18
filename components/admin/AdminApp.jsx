"use client";
import { useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { listOutbox, flushOutbox, dropOutbox, onOutbox } from "@/lib/offline/outbox";
import { fmtDate } from "@/lib/format";

/** Registers the admin app's service worker and keeps the offline outbox moving. Shows connection state and unsent actions. */
export default function AdminApp() {
  const [online, setOnline] = useState(true),
    [items, setItems] = useState([]),
    [open, setOpen] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setItems(await listOutbox());
    } catch {}
  }, []);
  const send = useCallback(async () => {
    await flushOutbox();
    refresh();
  }, [refresh]);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" }).catch(() => {});
    setOnline(navigator.onLine);
    refresh();
    send();
    const up = () => {
        setOnline(true);
        send();
      },
      down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const off = onOutbox(refresh);
    const t = setInterval(() => {
      if (navigator.onLine) send();
    }, 30000);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      off();
      clearInterval(t);
    };
  }, [refresh, send]);

  const waiting = items.length,
    refused = items.filter((i) => i.error?.final).length;
  if (online && !waiting) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-live="polite"
        className={`fixed left-1/2 top-[calc(env(safe-area-inset-top)+8px)] z-[45] flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-md ${!online ? "bg-warning-solid text-warning-on" : refused ? "bg-danger-solid text-danger-on" : "bg-info-solid text-info-on"}`}
      >
        <Icon name={online ? "refresh" : "wifi"} size={16} />
        {!online
          ? `Offline${waiting ? ` · ${waiting} waiting to send` : ""}`
          : refused
            ? `${refused} action${refused > 1 ? "s" : ""} need attention`
            : `Sending ${waiting}…`}
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Saved on this device">
        <p className="mb-4 text-sm text-muted">
          {online
            ? "You are online. Waiting actions are sent in the order you made them."
            : "You are offline. These will be sent automatically when the connection returns. Keep this app open or reopen it later."}
        </p>
        {!items.length ? (
          <p className="text-muted">Nothing waiting.</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((it) => (
              <li key={it.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{it.label}</p>
                    <p className="text-xs text-muted">{fmtDate(it.at)}</p>
                  </div>
                  {it.error?.final && (
                    <button
                      type="button"
                      onClick={() => dropOutbox(it.id)}
                      className="text-sm font-medium text-danger-fg underline"
                    >
                      Discard
                    </button>
                  )}
                </div>
                {it.error && (
                  <p className={`mt-1 text-sm ${it.error.final ? "text-danger-fg" : "text-muted"}`}>
                    {it.error.status === 401 ? "Sign in again to send this." : it.error.message}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {online && waiting > 0 && (
          <button type="button" onClick={send} className="btn btn-cta btn-sm mt-4">
            Send now
          </button>
        )}
      </Drawer>
    </>
  );
}
