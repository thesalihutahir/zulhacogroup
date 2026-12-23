"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { play, unlockSound } from "@/lib/sound";

const ago = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1
    ? "just now"
    : m < 60
      ? `${m} min ago`
      : m < 1440
        ? `${Math.round(m / 60)} h ago`
        : `${Math.round(m / 1440)} d ago`;
};
const ICON = { request: "list", approval: "check", task: "task", leave: "calendar", money: "wallet", info: "bell" };

/** Unread count and list, polled once for the whole admin shell (not once per bell). */
export function useInbox() {
  const [data, setData] = useState({ items: [], unread: 0 });
  const last = useRef(null);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/inbox", { cache: "no-store" });
      if (r.ok) setData(await r.json());
    } catch {}
  }, []);
  const check = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/inbox?count=1", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        // A new notification arrived since the last check (not on the first load).
        if (last.current !== null && j.unread > last.current) play("notify", { voice: "admin" });
        last.current = j.unread;
        setData((d) => ({ ...d, unread: j.unread }));
      }
    } catch {}
  }, []);
  useEffect(() => {
    unlockSound();
    check();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") check();
    }, 90000);
    return () => clearInterval(t);
  }, [check]);
  return { data, setData, load };
}

export default function NotificationBell({
  inbox,
  className = "relative grid h-11 w-11 place-items-center rounded-full text-fg transition hover:bg-panel",
}) {
  const router = useRouter();
  const { data, setData, load } = inbox;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) load();
  }, [open, load]);
  const go = async (n) => {
    if (!n.read) {
      setData((d) => ({
        unread: Math.max(0, d.unread - 1),
        items: d.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
      }));
      post("/api/admin/inbox", { action: "read", id: n.id }).catch(() => {});
    }
    setOpen(false);
    router.push(n.href);
  };
  const readAll = async () => {
    setData((d) => ({ unread: 0, items: d.items.map((x) => ({ ...x, read: true })) }));
    post("/api/admin/inbox", { action: "readAll" }).catch(() => {});
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={data.unread ? `Notifications, ${data.unread} unread` : "Notifications"}
        className={`relative ${className}`}
      >
        <Icon name="bell" size={21} />
        {data.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-danger-solid px-1 text-[11px] text-white">
            {data.unread > 9 ? "9+" : data.unread}
          </span>
        )}
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications"
        footer={
          data.unread > 0 ? (
            <button type="button" onClick={readAll} className="text-sm text-link underline">
              Mark all as read
            </button>
          ) : null
        }
      >
        {data.items.length ? (
          <ul className="space-y-2">
            {data.items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => go(n)}
                  className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left transition hover:bg-panel ${n.read ? "" : "bg-tint"}`}
                >
                  <Icon name={ICON[n.type] || "bell"} size={20} className="mt-0.5 shrink-0 text-link" />
                  <span className="min-w-0 flex-1">
                    <span className="block">{n.title}</span>
                    {n.body && <span className="block truncate text-sm text-muted">{n.body}</span>}
                    <span className="text-xs text-muted">{ago(n.at)}</span>
                  </span>
                  {!n.read && (
                    <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-muted">You are all caught up.</p>
        )}
      </Drawer>
    </>
  );
}
