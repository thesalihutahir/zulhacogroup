"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePhone, useLockScroll, useEscape, useOutside, useFocusTrap, useIsoLayoutEffect } from "@/lib/hooks";
import { Icon, IconButton } from "./core";

function usePortalReady() { const [r, setR] = useState(false); useEffect(() => setR(true), []); return r; }
const SIZES = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" };

/** Dialog. On phones it becomes a bottom sheet automatically. */
export function Modal({ open, onClose, title, children, footer, size = "md", dismissible = true, sheet = true }) {
  const ready = usePortalReady(), phone = usePhone() && sheet, ref = useRef(null), tid = useId();
  useLockScroll(open); useEscape(() => dismissible && onClose?.(), open); useFocusTrap(ref, open);
  if (!open || !ready) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-deep/60" onClick={dismissible ? onClose : undefined} aria-hidden="true" />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={title ? tid : undefined} tabIndex={-1}
        className={`relative flex max-h-[90dvh] w-full flex-col bg-card text-fg shadow-lg outline-none ${SIZES[size]} ${phone ? "animate-slide-up rounded-t-3xl safe-b" : "animate-scale-in rounded-3xl"}`}>
        {phone && <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />}
        {(title || dismissible) && (
          <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
            <h2 id={tid} className="!text-xl">{title}</h2>
            {dismissible && <IconButton icon="close" label="Close" onClick={onClose} className="-mr-2 -mt-1" />}
          </div>)}
        <div className="overflow-y-auto px-6 pb-4 pt-2">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>, document.body);
}
/** Side panel (detail views). Full width on phones. */
export function Drawer({ open, onClose, title, children, footer, width = "sm:max-w-md" }) {
  const ready = usePortalReady(), ref = useRef(null), tid = useId();
  useLockScroll(open); useEscape(() => onClose?.(), open); useFocusTrap(ref, open);
  if (!open || !ready) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-deep/60" onClick={onClose} aria-hidden="true" />
      <aside ref={ref} role="dialog" aria-modal="true" aria-labelledby={tid} tabIndex={-1} className={`relative flex h-full w-full animate-slide-in flex-col bg-card shadow-lg outline-none ${width}`}>
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4 safe-t"><h2 id={tid} className="!text-xl">{title}</h2><IconButton icon="close" label="Close" onClick={onClose} /></div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4 safe-b">{footer}</div>}
      </aside>
    </div>, document.body);
}
/** Anchored popover. `trigger({open,toggle,close})` renders the button. Becomes a bottom sheet on phones when sheetOnPhone. */
export function Popover({ trigger, children, align = "start", className = "", sheetOnPhone = false, sheetTitle, open: cOpen, onOpenChange, matchWidth = false }) {
  const [own, setOwn] = useState(false), open = cOpen ?? own, setOpen = onOpenChange ?? setOwn;
  const wrap = useRef(null), phone = usePhone(), [up, setUp] = useState(false), asSheet = sheetOnPhone && phone;
  useOutside(wrap, () => setOpen(false), open && !asSheet); useEscape(() => setOpen(false), open && !asSheet);
  useIsoLayoutEffect(() => { if (open && wrap.current) { const r = wrap.current.getBoundingClientRect(); setUp(window.innerHeight - r.bottom < 300 && r.top > 300); } }, [open]);
  const close = () => setOpen(false);
  const body = typeof children === "function" ? children({ close }) : children;
  return (
    <div ref={wrap} className={`relative ${matchWidth ? "block w-full" : "inline-block"}`}>
      {trigger({ open, toggle: () => setOpen(!open), close })}
      {open && (asSheet
        ? <Modal open onClose={close} title={sheetTitle} size="sm">{body}</Modal>
        : <div className={`absolute z-40 min-w-[12rem] animate-scale-in rounded-xl2 bg-card shadow-lg ring-1 ring-line ${up ? "bottom-full mb-2 origin-bottom" : "top-full mt-2 origin-top"} ${align === "end" ? "right-0" : "left-0"} ${matchWidth ? "w-full" : ""} ${className}`}>{body}</div>)}
    </div>
  );
}
/** Menu with keyboard support. items: [{label, icon, onClick, href, danger, disabled, divider}] */
export function DropdownMenu({ trigger, items, align = "end" }) {
  return (
    <Popover trigger={trigger} align={align} sheetOnPhone className="p-1.5">
      {({ close }) => <MenuList items={items} close={close} />}
    </Popover>
  );
}
function MenuList({ items, close }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus(); }, []);
  const onKey = (e) => {
    const els = [...ref.current.querySelectorAll('[role="menuitem"]:not([disabled])')], i = els.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
  };
  return (
    <div ref={ref} role="menu" onKeyDown={onKey} className="grid gap-0.5">
      {items.map((it, i) => it.divider ? <hr key={i} className="my-1 border-0 border-t border-line" /> : (
        <button key={i} role="menuitem" type="button" disabled={it.disabled} onClick={() => { close(); if (it.href) window.location.assign(it.href); else it.onClick?.(); }}
          className={`flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-left text-sm transition hover:bg-panel focus:bg-panel focus:outline-none sm:min-h-[38px] ${it.danger ? "text-danger-fg" : ""} disabled:opacity-50`}>
          {it.icon && <Icon name={it.icon} size={18} />}{it.label}
        </button>))}
    </div>
  );
}
export function Tooltip({ label, children, side = "top" }) {
  const [show, setShow] = useState(false), id = useId();
  return (
    <span className="relative inline-flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)} onFocus={() => setShow(true)} onBlur={() => setShow(false)}>
      <span aria-describedby={show ? id : undefined} className="inline-flex">{children}</span>
      {show && <span id={id} role="tooltip" className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-lg bg-fg px-2.5 py-1 text-xs text-page animate-fade-in ${side === "top" ? "bottom-full mb-2" : "top-full mt-2"}`}>{label}</span>}
    </span>
  );
}
