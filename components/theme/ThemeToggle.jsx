"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/core";

const OPTIONS = [
  ["light", "Light", "sun"],
  ["system", "System", "monitor"],
  ["dark", "Dark", "moon"],
];

export function applyTheme(pref) {
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const r = document.documentElement;
  r.setAttribute("data-theme", dark ? "dark" : "light");
  r.setAttribute("data-theme-pref", pref);
}

/** Custom three-way switch: Light / System / Dark. */
export default function ThemeToggle({ compact = false, className = "" }) {
  const [pref, setPref] = useState("system");
  useEffect(() => {
    setPref(localStorage.getItem("zg-theme") || "system");
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => {
      if ((localStorage.getItem("zg-theme") || "system") === "system") applyTheme("system");
    };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const choose = (p) => {
    setPref(p);
    try {
      localStorage.setItem("zg-theme", p);
    } catch {}
    applyTheme(p);
  };
  return (
    <div role="radiogroup" aria-label="Colour theme" className={`inline-flex rounded-full bg-panel p-1 ${className}`}>
      {OPTIONS.map(([k, label, icon]) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={pref === k}
          aria-label={label}
          title={label}
          onClick={() => choose(k)}
          className={`grid h-8 place-items-center rounded-full px-2.5 transition duration-200 ease-out active:scale-90 ${pref === k ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg"} ${compact ? "w-8 !px-0" : ""}`}
        >
          <Icon name={icon} size={16} />
        </button>
      ))}
    </div>
  );
}
