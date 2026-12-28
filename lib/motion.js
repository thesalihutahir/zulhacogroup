"use client";
import { useEffect, useRef, useState } from "react";
import { useIsoLayoutEffect } from "@/lib/hooks";

/* Movement that needs JavaScript. Everything else is CSS: app/globals.css, "Movement". */

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Shakes a form sideways: "no, that was not right". */
export function shake(el) {
  if (!el?.animate || calm()) return;
  const x = [0, -9, 8, -5, 3, 0];
  el.animate(
    x.map((v) => ({ transform: `translateX(${v}px)` })),
    { duration: 380 }
  );
}

/** Keeps something on the screen for a moment after it closes, so it can leave softly.
 *  Returns [show, leaving, content]: `content` is what it held while it was open. */
export function useLeave(open, content, ms = 180) {
  const [show, setShow] = useState(open),
    last = useRef(content);
  if (open) last.current = content;
  if (open && !show) setShow(true);
  useEffect(() => {
    if (open || !show) return;
    const id = setTimeout(() => setShow(false), calm() ? 0 : ms);
    return () => clearTimeout(id);
  }, [open, show, ms]);
  return [open || show, !open && show, last.current];
}

let live = false; // the first page is on the screen already, with its figures; counting would only make them jump
/** The figure to draw now, on its way to `value`: up from nothing when a page opens, from the old figure to the new
 *  one when it changes. */
export function useCount(value, ms = 800) {
  const [now, setNow] = useState(value),
    from = useRef(null);
  useIsoLayoutEffect(() => {
    const start = from.current ?? (live ? 0 : value);
    if (start === value || calm()) {
      from.current = value;
      setNow(value);
      return;
    }
    setNow(start);
    let id,
      at = null;
    const step = (t) => {
      at ??= t;
      const p = Math.min(1, (t - at) / ms),
        v = p === 1 ? value : start + (value - start) * (1 - Math.pow(1 - p, 4));
      from.current = v;
      setNow(v);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value, ms]);
  useEffect(() => {
    live = true;
  }, []);
  return now;
}
