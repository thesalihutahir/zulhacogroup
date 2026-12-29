"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePhone, useLockScroll, useEscape, useFocusTrap, useIsoLayoutEffect } from "@/lib/hooks";
import { Icon, IconButton } from "./core";
import { useLeave } from "@/lib/motion";
import { placePanel } from "@/lib/core/place.js";

function usePortalReady() {
  const [r, setR] = useState(false);
  useEffect(() => setR(true), []);
  return r;
}
const SIZES = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" };

/** Dialog. On phones it becomes a bottom sheet automatically. */
export function Modal({ open, onClose, title, children, footer, size = "md", dismissible = true, sheet = true }) {
  const ready = usePortalReady(),
    phone = usePhone() && sheet,
    ref = useRef(null),
    tid = useId();
  useLockScroll(open);
  useEscape(() => dismissible && onClose?.(), open);
  useFocusTrap(ref, open);
  const [show, leaving, held] = useLeave(open, { title, children, footer });
  if (!show || !ready) return null;
  if (leaving) ({ title, children, footer } = held);
  return createPortal(
    <div
      inert={leaving}
      data-leaving={leaving || undefined}
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
    >
      <div
        className="absolute inset-0 animate-fade-in bg-deep/60"
        onClick={dismissible ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? tid : undefined}
        tabIndex={-1}
        className={`relative flex max-h-[90dvh] w-full flex-col bg-card text-fg shadow-lg outline-none ${SIZES[size]} ${phone ? "animate-slide-up rounded-t-3xl safe-b" : "animate-scale-in rounded-card"}`}
      >
        {phone && <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />}
        {(title || dismissible) && (
          <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
            <h2 id={tid} className="!text-xl">
              {title}
            </h2>
            {dismissible && <IconButton icon="close" label="Close" onClick={onClose} className="-mr-2 -mt-1" />}
          </div>
        )}
        <div className="overflow-y-auto px-6 pb-4 pt-2">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
/** A finished step that takes the whole screen (a receipt): a cross at the top, the main buttons at the bottom. */
export function FullPage({ open, onClose, label, children, footer }) {
  const ready = usePortalReady(),
    ref = useRef(null);
  useLockScroll(open);
  useEscape(() => onClose?.(), open);
  useFocusTrap(ref, open);
  const [show, leaving, held] = useLeave(open, { label, children, footer });
  if (!show || !ready) return null;
  if (leaving) ({ label, children, footer } = held);
  return createPortal(
    <div
      inert={leaving}
      data-leaving={leaving || undefined}
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex animate-page-up flex-col bg-canvas text-fg outline-none"
    >
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-[max(12px,env(safe-area-inset-top))]">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="grid h-11 w-11 place-items-center rounded-full bg-card shadow-sm transition-transform active:scale-95"
        >
          <Icon name="close" size={20} />
        </button>
        <div className="mx-auto w-full max-w-md">{children}</div>
      </div>
      {footer && (
        <div className="px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-3.5">
          <div className="mx-auto flex max-w-md gap-2.5 [&>*]:flex-1">{footer}</div>
        </div>
      )}
    </div>,
    document.body
  );
}
/** Side panel (detail views). Full width on phones. */
export function Drawer({ open, onClose, title, children, footer, width = "sm:max-w-md", className = "bg-card" }) {
  const ready = usePortalReady(),
    ref = useRef(null),
    tid = useId();
  useLockScroll(open);
  useEscape(() => onClose?.(), open);
  useFocusTrap(ref, open);
  const [show, leaving, held] = useLeave(open, { title, children, footer, className });
  if (!show || !ready) return null;
  if (leaving) ({ title, children, footer, className } = held);
  return createPortal(
    <div inert={leaving} data-leaving={leaving || undefined} className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-deep/60" onClick={onClose} aria-hidden="true" />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tid}
        tabIndex={-1}
        className={`relative flex h-full w-full animate-slide-in flex-col shadow-lg outline-none ${className} ${width}`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4 safe-t">
          <h2 id={tid} className="!text-xl">
            {title}
          </h2>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4 safe-b">{footer}</div>
        )}
      </aside>
    </div>,
    document.body
  );
}
/** Anchored popover. `trigger({open,toggle,close})` renders the button. Becomes a bottom sheet on phones when sheetOnPhone.
 *  The panel is drawn in a portal with fixed positioning, so a scrolling or narrow parent (sidebar, rail, modal) can
 *  never clip it, and it flips and shifts to stay inside the window. */
export function Popover({
  trigger,
  children,
  align = "start",
  className = "",
  sheetOnPhone = false,
  sheetTitle,
  open: cOpen,
  onOpenChange,
  matchWidth = false,
}) {
  const [own, setOwn] = useState(false),
    open = cOpen ?? own,
    setOpen = onOpenChange ?? setOwn;
  const wrap = useRef(null),
    panel = useRef(null),
    phone = usePhone(),
    asSheet = sheetOnPhone && phone,
    ready = usePortalReady();
  const [pos, setPos] = useState(null);
  const close = () => setOpen(false);
  useEscape(close, open && !asSheet);
  useEffect(() => {
    if (!open || asSheet) return;
    const on = (e) => {
      if (!wrap.current?.contains(e.target) && !panel.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", on);
    return () => document.removeEventListener("pointerdown", on);
  }, [open, asSheet, setOpen]);
  useIsoLayoutEffect(() => {
    if (!open || asSheet) {
      setPos(null);
      return;
    }
    const place = () => {
      if (!wrap.current || !panel.current) return;
      const t = wrap.current.getBoundingClientRect(),
        p = panel.current;
      if (matchWidth) p.style.width = `${t.width}px`;
      setPos(
        placePanel(
          t,
          { w: p.offsetWidth, h: p.offsetHeight },
          { w: window.innerWidth, h: window.innerHeight },
          { align }
        )
      );
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, asSheet, align, matchWidth, ready]);
  const body = typeof children === "function" ? children({ close }) : children;
  return (
    <div ref={wrap} className={`relative ${matchWidth ? "block w-full" : "inline-block max-w-full"}`}>
      {trigger({ open, toggle: () => setOpen(!open), close })}
      {open &&
        (asSheet ? (
          <Modal open onClose={close} title={sheetTitle} size="sm">
            {body}
          </Modal>
        ) : (
          ready &&
          createPortal(
            <div
              ref={panel}
              style={
                pos ? { top: pos.top, left: pos.left, maxHeight: pos.maxH } : { top: 0, left: 0, visibility: "hidden" }
              }
              className={`fixed z-[60] min-w-[12rem] max-w-[calc(100vw-16px)] overflow-y-auto animate-scale-in rounded-row bg-card text-fg shadow-lg ring-1 ring-line ${pos?.up ? "origin-bottom" : "origin-top"} ${className}`}
            >
              {body}
            </div>,
            document.body
          )
        ))}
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
  useEffect(() => {
    ref.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();
  }, []);
  const onKey = (e) => {
    const els = [...ref.current.querySelectorAll('[role="menuitem"]:not([disabled])')],
      i = els.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    }
  };
  return (
    <div ref={ref} role="menu" onKeyDown={onKey} className="grid gap-0.5">
      {items.map((it, i) =>
        it.divider ? (
          <hr key={i} className="my-1 border-0 border-t border-line" />
        ) : (
          <button
            key={i}
            role="menuitem"
            type="button"
            disabled={it.disabled}
            onClick={() => {
              close();
              if (it.href) window.location.assign(it.href);
              else it.onClick?.();
            }}
            className={`flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-left text-sm transition hover:bg-panel focus:bg-panel focus:outline-none sm:min-h-[38px] ${it.danger ? "text-danger-fg" : ""} disabled:opacity-50`}
          >
            {it.icon && <Icon name={it.icon} size={18} />}
            {it.label}
          </button>
        )
      )}
    </div>
  );
}
export function Tooltip({ label, children, side = "top" }) {
  const [show, setShow] = useState(false),
    id = useId();
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
    >
      <span aria-describedby={show ? id : undefined} className="inline-flex">
        {children}
      </span>
      {show && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-lg bg-fg px-2.5 py-1 text-xs text-page animate-fade-in ${side === "top" ? "bottom-full mb-2" : "top-full mt-2"}`}
        >
          {label}
        </span>
      )}
    </span>
  );
}
