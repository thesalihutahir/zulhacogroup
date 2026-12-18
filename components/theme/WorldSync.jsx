"use client";
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { worldFromUrl, DIVISION_SLUGS } from "@/lib/world";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
const html = () => document.documentElement;

/** Paints the browser chrome (address bar, status bar) in the current page colour. */
function syncChrome() {
  const v = getComputedStyle(html()).getPropertyValue("--c-page").trim().split(/\s+/).map(Number);
  if (v.length !== 3 || v.some(isNaN)) return;
  const hex = "#" + v.map((n) => n.toString(16).padStart(2, "0")).join("");
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", hex));
}

function apply(urlWorld) {
  const r = html();
  const w = r.getAttribute("data-world-page") || urlWorld;
  if (w && w !== "group") {
    if (r.getAttribute("data-world") !== w) r.setAttribute("data-world", w);
  } else if (r.hasAttribute("data-world")) r.removeAttribute("data-world");
  syncChrome();
}

/**
 * Keeps <html data-world> in step with the page, so header, footer, background, buttons, focus rings and
 * the browser bar all take the division's palette. Mounted once in the public shell.
 */
export function WorldSync() {
  const path = usePathname() || "/",
    search = useSearchParams()?.toString() || "";
  const urlWorld = worldFromUrl(path, search ? `?${search}` : "");
  useIso(() => {
    apply(urlWorld);
  }, [urlWorld]);
  useEffect(() => {
    const mo = new MutationObserver(() => apply(worldFromUrl(location.pathname, location.search)));
    mo.observe(html(), { attributes: true, attributeFilter: ["data-world-page", "data-theme"] });
    return () => {
      mo.disconnect();
      const r = html();
      r.removeAttribute("data-world");
      r.removeAttribute("data-world-page");
    };
  }, []);
  return null;
}

/** Put on a page whose division only the data knows (a service, an order, a job advert). */
export function WorldMark({ world }) {
  const w = DIVISION_SLUGS.includes(world) ? world : null;
  useIso(() => {
    if (!w) return;
    html().setAttribute("data-world-page", w);
    return () => html().removeAttribute("data-world-page");
  }, [w]);
  if (!w) return null;
  // First load: switch before the rest of the page paints.
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `document.documentElement.setAttribute('data-world-page','${w}');document.documentElement.setAttribute('data-world','${w}');`,
      }}
    />
  );
}

const sub = (cb) => {
  const mo = new MutationObserver(cb);
  mo.observe(html(), { attributes: true, attributeFilter: ["data-world"] });
  return () => mo.disconnect();
};
/** The current world, for components that change shape per division (the bottom bar, the logo). */
export function useWorld(fallback = null) {
  return useSyncExternalStore(
    sub,
    () => html().getAttribute("data-world"),
    () => fallback
  );
}
