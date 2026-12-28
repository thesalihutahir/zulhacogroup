"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { Icon } from "@/components/ui/core";
import { IconCircle } from "@/components/ui/app";
import { Drawer } from "@/components/ui/overlay";
import { useLive } from "@/components/live/LiveUpdates";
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

/** Unread count and list, kept live (and checked now and then) once for the whole admin shell (not once per bell). */
export function useInbox() {
  const [data, setData] = useState({ items: [], unread: 0 });
  const last = useRef(null);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/inbox", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        setData((d) => ({ ...d, ...j }));
      }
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
        setData((d) => ({ ...d, unread: j.unread, counts: j.counts || {} }));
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
  // A new notification shows at once; other changes move the counts in the side menu, so those wait a moment.
  const due = useRef(null);
  useLive(({ what, mine }) => {
    if (due.current && !(mine && what.includes("inbox"))) return;
    clearTimeout(due.current);
    due.current = setTimeout(
      () => {
        due.current = null;
        check();
      },
      mine && what.includes("inbox") ? 300 : 4000
    );
  });
  useEffect(() => () => clearTimeout(due.current), []);
  return { data, setData, load };
}

/** The list itself, in the drawer on computers and as a page on phones. */
export function InboxList({ inbox, onGo }) {
  const router = useRouter();
  const { data, setData } = inbox;
  const go = (n) => {
    if (!n.read) {
      setData((d) => ({
        ...d,
        unread: Math.max(0, d.unread - 1),
        items: d.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
      }));
      post("/api/admin/inbox", { action: "read", id: n.id }).catch(() => {});
    }
    onGo?.();
    router.push(n.href);
  };
  if (!data.items.length) return <p className="py-10 text-center text-muted">You are all caught up.</p>;
  return (
    <ul className="divide-y divide-line/60">
      {data.items.map((n) => (
        <li key={n.id}>
          <button
            type="button"
            onClick={() => go(n)}
            className="flex min-h-[66px] w-full items-center gap-3 rounded-row px-3 py-3 text-left transition-colors hover:bg-tint/60 active:bg-tint"
          >
            <IconCircle icon={ICON[n.type] || "bell"} size={42} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-snug tracking-[-0.01em]">{n.title}</span>
              <span className="line-clamp-2 block text-[13px] leading-snug text-muted">
                {[n.body, ago(n.at)].filter(Boolean).join(". ")}
              </span>
            </span>
            {!n.read && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-mark" role="img" aria-label="Unread" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
export const readAll = ({ setData }) => {
  setData((d) => ({ ...d, unread: 0, items: d.items.map((x) => ({ ...x, read: true })) }));
  post("/api/admin/inbox", { action: "readAll" }).catch(() => {});
};

export default function NotificationBell({
  inbox,
  className = "grid h-11 w-11 place-items-center rounded-full text-fg transition hover:bg-panel",
}) {
  const { data, load } = inbox;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) load();
  }, [open, load]);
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
          <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-danger-solid ring-2 ring-card" />
        )}
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications"
        footer={
          data.unread > 0 ? (
            <button type="button" onClick={() => readAll(inbox)} className="text-sm text-link underline">
              Mark all as read
            </button>
          ) : null
        }
      >
        <InboxList inbox={inbox} onGo={() => setOpen(false)} />
      </Drawer>
    </>
  );
}
