"use client";
import { useRef } from "react";
import { Icon } from "@/components/ui/core";

/** Horizontal snap-scroll strip with arrow buttons (desktop) and touch swipe (phones). */
export default function FilmStrip({ children, className = "" }) {
  const ref = useRef(null);
  const go = (d) =>
    ref.current?.scrollBy({ left: d * Math.min(ref.current.clientWidth * 0.8, 520), behavior: "smooth" });
  return (
    <div className="relative">
      <div
        ref={ref}
        className={`no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 ${className}`}
      >
        {children}
      </div>
      <div className="mt-5 hidden justify-end gap-2 lg:flex">
        <button
          type="button"
          aria-label="Scroll left"
          onClick={() => go(-1)}
          className="grid h-11 w-11 place-items-center rounded-full ring-1 ring-line transition hover:bg-panel"
        >
          <Icon name="left" size={18} />
        </button>
        <button
          type="button"
          aria-label="Scroll right"
          onClick={() => go(1)}
          className="grid h-11 w-11 place-items-center rounded-full ring-1 ring-line transition hover:bg-panel"
        >
          <Icon name="right" size={18} />
        </button>
      </div>
    </div>
  );
}
