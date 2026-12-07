"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Fades elements with the .reveal class into view once, as they scroll in. Cheap: one IntersectionObserver. */
export default function RevealOnScroll() {
  const path = usePathname();
  useEffect(() => {
    const els = [...document.querySelectorAll(".reveal:not(.is-in)")];
    if (!els.length) return;
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { els.forEach((e) => e.classList.add("is-in")); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [path]);
  return null;
}
