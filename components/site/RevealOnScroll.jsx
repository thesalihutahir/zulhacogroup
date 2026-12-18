"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Fades `.reveal` elements in once as they scroll into view, including ones rendered after the page loads.
 *  Only active when the early theme script set data-reveal="on"; otherwise everything is simply visible. */
export default function RevealOnScroll() {
  const path = usePathname();
  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-reveal") !== "on") return;
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    const watch = (scope) => scope.querySelectorAll?.(".reveal:not(.is-in)").forEach((el) => io.observe(el));
    watch(document);
    const mo = new MutationObserver((ms) =>
      ms.forEach((m) =>
        m.addedNodes.forEach((n) => {
          if (n.nodeType !== 1) return;
          if (n.matches(".reveal:not(.is-in)")) io.observe(n);
          watch(n);
        })
      )
    );
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [path]);
  return null;
}
