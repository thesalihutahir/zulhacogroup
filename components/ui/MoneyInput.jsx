"use client";
import { useLayoutEffect, useRef } from "react";
import { plainMoney, typedMoney } from "@/lib/format";

/**
 * The box for typing any naira amount: commas appear while the person types, and kobo is kept to two digits.
 * `value`: a number, or the text `onChange` gave. `onChange(text)` gets plain text without commas ("23004756.75"), so
 * Number(text) is exact. `sign`: ₦ in front, inside the box. `big`: the same, large, for a form's one main amount.
 */
export default function MoneyInput({ value, onChange, onBlur, big = false, sign = big, className = "", ...p }) {
  const box = useRef(null),
    caret = useRef(null); // how many digits and dots stand before the cursor, so commas do not push it around
  const text = typedMoney(value);
  useLayoutEffect(() => {
    const el = box.current,
      n = caret.current;
    caret.current = null;
    if (n === null || !el || document.activeElement !== el) return;
    let at = 0;
    for (let seen = 0; at < text.length && seen < n; at++) if (text[at] !== ",") seen++;
    el.setSelectionRange(at, at);
  });
  const typed = (e) => {
    const raw = e.target.value,
      before = raw.slice(0, e.target.selectionStart ?? raw.length),
      all = plainMoney(raw),
      // Typing over a lone 0 replaces it.
      next = plainMoney(value) === "0" && /^0\d$/.test(all) ? all[1] : all;
    // Counted on the tidied text, so a leading ".", which becomes "0.", keeps the cursor after it.
    caret.current = Math.min(plainMoney(before).length, next.length);
    // The same amount again (a letter, or a comma taken out): nothing to tell the form, but the box must be put right.
    if (next === plainMoney(value)) {
      e.target.value = text;
      let at = 0;
      for (let seen = 0; at < text.length && seen < caret.current; at++) if (text[at] !== ",") seen++;
      e.target.setSelectionRange(at, at);
      caret.current = null;
    } else onChange(next);
  };
  // "1,250.5" becomes "1,250.50", "1,250." becomes "1,250" and "0,500" becomes "500" on leaving the box.
  const left = (e) => {
    const now = plainMoney(value),
      tidy = now && plainMoney(Number(now));
    if (tidy !== now && !/\.00$/.test(now)) onChange(tidy);
    onBlur?.(e);
  };
  const naira = sign && (big || text || /^\d/.test(p.placeholder || "0")); // not before words, such as "If you know it"
  const input = (
    <input
      autoComplete="off"
      {...p}
      ref={box}
      type="text"
      inputMode="decimal"
      className={`input tabular-nums ${big ? "!min-h-[64px] !pl-[2.4rem] !text-[1.75rem] font-bold tracking-[-0.02em]" : naira ? "!pl-[1.75rem]" : ""} ${className}`}
      value={text}
      onChange={typed}
      onBlur={left}
    />
  );
  if (!sign) return input;
  return (
    <div className="relative">
      <span
        hidden={!naira}
        className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 ${big ? "text-[1.75rem] font-bold" : `text-base ${text ? "" : "text-muted"}`}`}
      >
        ₦
      </span>
      {input}
    </div>
  );
}
