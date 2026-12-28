"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { play } from "@/lib/sound";
import { useIsoLayoutEffect } from "@/lib/hooks";
import { calm } from "@/lib/motion";

const SHIFT = 272,
  EASE = "transform .22s cubic-bezier(.2,.8,.2,1), border-radius .22s";
const PHONE = "(max-width: 1023.98px)";

/** True when the finger is on something that uses sideways movement itself (chips, tables, sliders, text fields). */
function busySideways(el, stop) {
  for (let n = el; n && n !== stop; n = n.parentElement) {
    if (n.matches?.("input, textarea, select, canvas, video, [data-no-swipe]")) return true;
    if (n.scrollWidth > n.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}

/**
 * The page that slides aside to show the side menu behind it. While it is moving or open, the page is held in a
 * fixed frame at the place the person had scrolled to; when it closes, normal scrolling comes back at the same spot.
 * Refs: stage (the frame), page (what slides), inner (its content).
 */
export function useSlide() {
  const stage = useRef(null),
    page = useRef(null),
    inner = useRef(null);
  const [open, setOpen] = useState(false);
  const st = useRef({ up: false, y: 0, timer: 0, open: false });

  const paint = (p) => {
    const s = page.current?.style;
    if (!s) return;
    s.transform = `translateX(${SHIFT * p}px) scale(${1 - 0.14 * p})`;
    s.borderRadius = `${30 * p}px`;
    stage.current.style.setProperty("--out", p); // the menu's rows follow (app/globals.css)
  };
  const lift = useCallback(() => {
    clearTimeout(st.current.timer);
    if (st.current.up || !stage.current) return;
    st.current.up = true;
    st.current.y = window.scrollY;
    stage.current.dataset.up = "";
    inner.current.style.marginTop = `${-st.current.y}px`;
    paint(0);
  }, []);
  const drop = useCallback(() => {
    if (!st.current.up || !stage.current) return;
    st.current.up = false;
    delete stage.current.dataset.up;
    inner.current.style.marginTop = "";
    Object.assign(page.current.style, { transform: "", borderRadius: "", transition: "" });
    window.scrollTo({ top: st.current.y, behavior: "instant" });
  }, []);
  const settle = useCallback(
    (to) => {
      lift();
      if (!page.current) return;
      page.current.style.transition = calm() ? "none" : EASE;
      page.current.getBoundingClientRect(); // start from where the finger left it
      paint(to ? 1 : 0);
      if (to !== st.current.open) play(to ? "open" : "close", { voice: "admin" });
      st.current.open = to;
      setOpen(to);
      clearTimeout(st.current.timer);
      if (!to) st.current.timer = setTimeout(drop, calm() ? 0 : 230);
    },
    [lift, drop]
  );
  const show = useCallback(() => settle(true), [settle]);
  const hide = useCallback(() => st.current.open && settle(false), [settle]);
  /** After moving to another page the old scroll place no longer means anything. */
  const forget = useCallback(() => {
    st.current.y = 0;
    if (inner.current) inner.current.style.marginTop = "";
  }, []);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let from = null;
    const start = (e) => {
      if (e.touches.length !== 1 || !window.matchMedia(PHONE).matches) return (from = null);
      if (!st.current.open && busySideways(e.target, el)) return (from = null);
      const t = e.touches[0];
      from = { x: t.clientX, y: t.clientY, at: e.timeStamp, dx: 0, on: false, base: st.current.open ? 1 : 0 };
    };
    const move = (e) => {
      if (!from) return;
      const t = e.touches[0],
        dx = t.clientX - from.x,
        dy = t.clientY - from.y;
      if (!from.on) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) > Math.abs(dx) || (from.base ? dx > 0 : dx < 0)) return (from = null);
        from.on = true;
        lift();
        page.current.style.transition = "none";
      }
      from.dx = dx;
      paint(Math.min(1, Math.max(0, from.base + dx / SHIFT)));
    };
    const end = (e) => {
      if (from?.on) {
        const speed = from.dx / Math.max(1, e.timeStamp - from.at),
          at = from.base + from.dx / SHIFT;
        settle(Math.abs(speed) > 0.4 ? speed > 0 : at > 0.5);
      }
      from = null;
    };
    const wide = window.matchMedia(PHONE);
    const resized = () => {
      if (wide.matches || !st.current.up) return;
      st.current.open = false;
      setOpen(false);
      drop();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    wide.addEventListener("change", resized);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      wide.removeEventListener("change", resized);
    };
  }, [lift, drop, settle]);

  // Leaving the admin while the menu is open must not leave anything behind.
  useIsoLayoutEffect(() => {
    const s = st.current;
    return () => clearTimeout(s.timer);
  }, []);
  return { stage, page, inner, open, show, hide, forget };
}
