"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/core";

const ROWS = 2,
  PER_ROW = 4;

/** Phone home menu: the pages this person can open as tiles, two rows of four. "More" opens the rest right here. */
export default function QuickMenu({ items }) {
  const [all, setAll] = useState(false);
  const fits = items.length <= ROWS * PER_ROW;
  const shown = fits || all ? items : items.slice(0, ROWS * PER_ROW - 1);
  const tile =
    "flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-row bg-card px-1 py-3 text-center text-[13px] font-medium leading-tight text-fg no-underline shadow-sm active:scale-[0.98]";
  return (
    <section aria-label="Menu" className="sm:hidden">
      <ul className="grid grid-cols-4 gap-2.5">
        {shown.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className={tile}>
              <Icon name={i.icon} size={24} className="text-link" />
              <span className="line-clamp-2">{i.label}</span>
            </Link>
          </li>
        ))}
        {!fits && (
          <li>
            <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={`${tile} w-full`}>
              <Icon name={all ? "up" : "more"} size={24} className="text-link" />
              <span>{all ? "Less" : "More"}</span>
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
