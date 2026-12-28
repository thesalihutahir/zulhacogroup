"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEscape, useLockScroll, useFocusTrap } from "@/lib/hooks";
import { Icon, IconButton } from "@/components/ui/core";

/** Full-screen image viewer. items: [{src, alt, caption, download}] */
export default function Lightbox({ items, index, onClose, onIndex }) {
  const open = index !== null && index !== undefined,
    [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const box = useRef(null);
  useLockScroll(open);
  useEscape(onClose, open);
  useFocusTrap(box, open);
  useEffect(() => {
    if (!open) return;
    const on = (e) => {
      if (e.key === "ArrowRight") onIndex((index + 1) % items.length);
      if (e.key === "ArrowLeft") onIndex((index - 1 + items.length) % items.length);
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [open, index, items.length, onIndex]);
  if (!open || !ready) return null;
  const it = items[index];
  return createPortal(
    <div
      ref={box}
      tabIndex={-1}
      className="fixed inset-0 z-[60] flex animate-fade-in flex-col bg-black/90 outline-none"
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
    >
      <div className="flex items-center justify-between p-3 text-white">
        <span className="text-sm text-white/70">
          {index + 1} / {items.length}
        </span>
        <div className="flex items-center gap-1">
          {it.download && (
            <a
              href={it.download}
              download={it.alt || ""}
              aria-label="Save to this device"
              title="Save to this device"
              className="grid h-11 w-11 place-items-center rounded-full text-white hover:bg-white/15"
            >
              <Icon name="download" size={20} />
            </a>
          )}
          <IconButton
            icon="close"
            label="Close"
            size={44}
            onClick={onClose}
            className="!text-white hover:!bg-white/15"
          />
        </div>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16"
        role="presentation"
        onClick={onClose}
      >
        <img
          src={it.src}
          alt={it.alt || ""}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full animate-scale-in rounded-lg object-contain"
        />
        {items.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous"
              onClick={(e) => {
                e.stopPropagation();
                onIndex((index - 1 + items.length) % items.length);
              }}
              className="absolute left-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:grid"
            >
              <Icon name="left" />
            </button>
            <button
              type="button"
              aria-label="Next"
              onClick={(e) => {
                e.stopPropagation();
                onIndex((index + 1) % items.length);
              }}
              className="absolute right-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:grid"
            >
              <Icon name="right" />
            </button>
          </>
        )}
      </div>
      {it.caption && <p className="p-4 text-center text-white/85 safe-b">{it.caption}</p>}
    </div>,
    document.body
  );
}
