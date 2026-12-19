"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/core";
import { useEscape, useLockScroll, useFocusTrap } from "@/lib/hooks";

/** Quick search (Ctrl/⌘ + K): jump to pages, requests, orders, invoices, customers, people and tasks. */
/** Quick search (Ctrl/⌘ K). Render it once per page; buttons open it through `open`/`onOpenChange` or `trigger`. */
export default function CommandPalette({ items, trigger, open: cOpen, onOpenChange }) {
  const router = useRouter(),
    input = useRef(null),
    panel = useRef(null);
  const [own, setOwn] = useState(false),
    open = cOpen ?? own,
    setOpen = onOpenChange ?? setOwn;
  const [ready, setReady] = useState(false),
    [q, setQ] = useState(""),
    [remote, setRemote] = useState([]),
    [busy, setBusy] = useState(false),
    [sel, setSel] = useState(0);
  useEffect(() => setReady(true), []);
  useLockScroll(open);
  useEscape(() => setOpen(false), open);
  useFocusTrap(panel, open);
  useEffect(() => {
    const on = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, []);
  useEffect(() => {
    if (open) {
      setQ("");
      setRemote([]);
      setSel(0);
      setTimeout(() => input.current?.focus(), 30);
    }
  }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) {
      setRemote([]);
      setBusy(false);
      return;
    }
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/admin/search?q=${encodeURIComponent(q.trim())}`);
        const j = r.ok ? await r.json() : { results: [] };
        setRemote(j.results || []);
      } catch {
        setRemote([]);
      }
      setBusy(false);
    }, 320);
    return () => clearTimeout(t);
  }, [q]);
  const pages = useMemo(
    () =>
      items
        .filter((i) => !q.trim() || i.label.toLowerCase().includes(q.trim().toLowerCase()))
        .slice(0, 6)
        .map((i) => ({ type: "Go to", title: i.label, subtitle: i.section, href: i.href, icon: i.icon })),
    [items, q]
  );
  const all = [...remote, ...pages];
  const go = (r) => {
    setOpen(false);
    router.push(r.href);
  };
  const key = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(all.length - 1, s + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === "Enter" && all[sel]) go(all[sel]);
  };
  return (
    <>
      {trigger?.({ open: () => setOpen(true) })}
      {open &&
        ready &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-start justify-center bg-black/50 p-0 animate-fade-in sm:p-6 sm:pt-[12vh]"
            onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Search"
          >
            <div
              ref={panel}
              className="flex max-h-full w-full flex-col overflow-hidden bg-card shadow-lg animate-scale-in sm:max-w-xl sm:rounded-card sm:ring-1 sm:ring-line"
            >
              <div className="flex items-center gap-3 border-b border-line px-4 safe-t">
                <Icon name="search" size={20} className="text-muted" />
                <input
                  ref={input}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setSel(0);
                  }}
                  onKeyDown={key}
                  placeholder="Search requests, orders, invoices, people…"
                  aria-label="Search"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="cmd-list"
                  className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
                />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-2 py-1 text-sm text-muted hover:bg-panel"
                >
                  Esc
                </button>
              </div>
              <ul id="cmd-list" role="listbox" className="min-h-[120px] flex-1 overflow-y-auto p-2 sm:max-h-[60vh]">
                {all.map((r, i) => (
                  <li key={`${r.type}-${r.href}-${i}`} role="option" aria-selected={i === sel}>
                    <button
                      type="button"
                      onMouseEnter={() => setSel(i)}
                      onClick={() => go(r)}
                      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left ${i === sel ? "bg-tint" : ""}`}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-panel">
                        {r.icon ? (
                          <Icon name={r.icon} size={18} />
                        ) : (
                          <span className="text-[10px] uppercase tracking-wide text-muted">{r.type.slice(0, 3)}</span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{r.title}</span>
                        <span className="block truncate text-sm text-muted">{r.subtitle}</span>
                      </span>
                      <span className="text-xs text-muted">{r.type}</span>
                    </button>
                  </li>
                ))}
                {!all.length && (
                  <li className="p-8 text-center text-muted">
                    {busy ? "Searching…" : q.trim().length < 2 ? "Type at least two letters." : "Nothing found."}
                  </li>
                )}
                {busy && all.length > 0 && <li className="p-2 text-center text-xs text-muted">Searching…</li>}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
