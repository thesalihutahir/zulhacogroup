"use client";
import { useEffect, useLayoutEffect, useState } from "react";

export function useMediaQuery(q) {
  const [m, setM] = useState(false);
  useEffect(() => { const mq = window.matchMedia(q); const on = () => setM(mq.matches); on(); mq.addEventListener("change", on); return () => mq.removeEventListener("change", on); }, [q]);
  return m;
}
/** true on phones (< 640px). Before hydration it is false (desktop layout), then corrects. */
export const usePhone = () => !useMediaQuery("(min-width: 640px)");
export const useDesktop = () => useMediaQuery("(min-width: 1024px)");

export function useLockScroll(active) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [active]);
}
export function useEscape(handler, active = true) {
  useEffect(() => {
    if (!active) return;
    const on = (e) => { if (e.key === "Escape") { e.stopPropagation(); handler(e); } };
    document.addEventListener("keydown", on); return () => document.removeEventListener("keydown", on);
  }, [handler, active]);
}
export function useOutside(ref, handler, active = true) {
  useEffect(() => {
    if (!active) return;
    const on = (e) => { if (ref.current && !ref.current.contains(e.target)) handler(e); };
    document.addEventListener("pointerdown", on); return () => document.removeEventListener("pointerdown", on);
  }, [ref, handler, active]);
}
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
/** Keeps Tab inside the container, focuses it on open and restores focus on close. */
export function useFocusTrap(ref, active) {
  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current, prev = document.activeElement;
    const first = el.querySelector("[data-autofocus]") || el.querySelector(FOCUSABLE) || el;
    first.focus?.({ preventScroll: true });
    const on = (e) => {
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!f.length) { e.preventDefault(); return; }
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    el.addEventListener("keydown", on);
    return () => { el.removeEventListener("keydown", on); prev?.focus?.({ preventScroll: true }); };
  }, [ref, active]);
}
export const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** Adds `.is-in` to `.reveal` elements when they scroll into view (once). Lightweight, no library. */
export function useReveal(rootRef) {
  useEffect(() => {
    const root = rootRef?.current || document;
    const els = [...root.querySelectorAll(".reveal:not(.is-in)")];
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("is-in")); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach((e) => io.observe(e)); return () => io.disconnect();
  });
}
