"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar, Icon } from "@/components/ui/core";
import { readAddresses } from "@/lib/core/mailboxes.js";

const nameIn = (v) => /^(.*?)\s*<[^<>]+>$/.exec(v)?.[1] || v;
const emailIn = (v) => readAddresses(v).list[0] || v;
/** "Amina Bello <amina@x.com>, b@y.com" ↔ what the field shows. */
export const splitTo = (s) =>
  String(s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

/** To, Copy to and Hidden copy to: each address is a chip, and names appear while one is typed. */
export default function AddressField({ label, value, onChange, autoFocus, after }) {
  const [q, setQ] = useState(""),
    [found, setFound] = useState([]),
    [at, setAt] = useState(0),
    input = useRef(null),
    id = useId();
  const words = q.trim();
  useEffect(() => {
    if (!words) return setFound([]);
    let gone = false;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/admin/mail?${new URLSearchParams({ people: words })}`),
          j = await r.json();
        if (!gone && r.ok) {
          setFound(j.people.filter((p) => !value.some((v) => emailIn(v) === p.email)));
          setAt(0);
        }
      } catch {}
    }, 160);
    return () => {
      gone = true;
      clearTimeout(t);
    };
    // What is chosen already does not change while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words]);
  const add = (list) => {
    const have = value.map(emailIn);
    onChange([...value, ...list.filter((v) => !have.includes(emailIn(v)))]);
    setQ("");
    setFound([]);
  };
  const pick = (p) => add([`${p.name.replace(/[,;<>"]/g, " ").trim()} <${p.email}>`]);
  /** Keeps what was typed, when there is an address in it. */
  const take = (text = q) => {
    if (/@/.test(text)) add(splitTo(text.replace(/[;\n]/g, ",")));
  };
  const open = found.length > 0 && !!words;
  return (
    <div className="relative flex min-h-[56px] items-start gap-3 border-b border-line/60 px-5 py-2.5 text-[15px]">
      <label htmlFor={id} className="w-[72px] shrink-0 pt-1.5 text-muted">
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onClick={() => input.current?.focus()}>
        {value.map((v) => {
          const wrong = readAddresses(v).bad.length > 0;
          return (
            <span
              key={v}
              title={emailIn(v)}
              className={`flex h-9 max-w-full items-center gap-2 rounded-full pl-1 pr-1.5 text-[14px] font-medium ${wrong ? "bg-danger-bg text-danger-fg" : "bg-tint"}`}
            >
              <Avatar name={nameIn(v)} size={28} />
              <span className="min-w-0 truncate">{nameIn(v)}</span>
              <button
                type="button"
                aria-label={`Remove ${nameIn(v)}`}
                onClick={() => onChange(value.filter((x) => x !== v))}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-line"
              >
                <Icon name="cross" size={13} />
              </button>
            </span>
          );
        })}
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open ? `${id}-${at}` : undefined}
          value={q}
          onChange={(e) => {
            const v = e.target.value;
            if (/[,;]\s*$/.test(v)) take(v);
            else setQ(v);
          }}
          onPaste={(e) => {
            const t = e.clipboardData.getData("text");
            if (!/@/.test(t)) return;
            e.preventDefault();
            take(q + t);
          }}
          onBlur={() => take()}
          onKeyDown={(e) => {
            if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              setAt((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
            } else if (e.key === "Enter" || (e.key === "Tab" && words)) {
              if (e.key === "Enter" || open) e.preventDefault();
              if (open) pick(found[at]);
              else take();
            } else if (e.key === "Escape" && open) {
              e.stopPropagation();
              setFound([]);
            } else if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
          }}
          className="min-h-[36px] min-w-[120px] flex-1 bg-transparent text-base outline-none sm:text-[15px]"
        />
      </div>
      {after}
      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="People"
          className="absolute left-3 right-3 top-full z-30 -mt-1 max-h-[320px] overflow-y-auto rounded-[18px] bg-card p-1.5 shadow-lg ring-1 ring-line/60 sm:left-20 sm:right-auto sm:w-[360px]"
        >
          {found.map((p, i) => (
            <li
              key={p.email}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              onPointerDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              onPointerEnter={() => setAt(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-[13px] px-2.5 py-2 ${i === at ? "bg-tint" : ""}`}
            >
              <Avatar name={p.name} size={34} />
              <span className="min-w-0 flex-1 text-[14px] leading-tight">
                <b className="block truncate font-semibold">{p.name}</b>
                <span className="block truncate text-[13px] text-muted">{p.email}</span>
              </span>
              <span className="shrink-0 text-[13px] text-muted">{p.kind}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
