"use client";
import { forwardRef, useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon, Button } from "./core";
import { Popover } from "./overlay";
import { fmtISO } from "@/lib/format";

/** Label + control + hint/error. children can be a node or ({id, ...aria}) => node */
export function Field({ label, hint, error, required, children, className = "" }) {
  const id = useId(),
    aria = { id, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-d` : undefined };
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="field-label">
          {label}
          {required && <span className="text-danger-fg"> *</span>}
        </label>
      )}
      {typeof children === "function" ? children(aria) : children}
      {(error || hint) && (
        <p id={`${id}-d`} className={`mt-1 text-sm ${error ? "text-danger-fg" : "text-muted"}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
export const TextInput = forwardRef(function TextInput({ className = "", ...p }, ref) {
  return <input ref={ref} className={`input ${className}`} {...p} />;
});
/** A password box with an eye button to look at what was typed. */
export function PasswordInput({ className = "", ...p }) {
  const [shown, setShown] = useState(false),
    ref = useRef(null);
  return (
    <div className="relative">
      <input
        ref={ref}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...p}
        type={shown ? "text" : "password"}
        className={`input password-box !pr-12 ${className}`}
      />
      <button
        type="button"
        aria-label={shown ? "Hide password" : "Show password"}
        aria-controls={p.id}
        title={shown ? "Hide password" : "Show password"}
        onPointerDown={(e) => e.preventDefault() /* the cursor and the keyboard stay in the box */}
        onClick={() => setShown(!shown)}
        className={`absolute inset-y-0 right-0 grid w-12 place-items-center rounded-lg transition-colors hover:text-fg ${shown ? "text-fg" : "text-muted"}`}
      >
        <Icon key={shown ? "off" : "on"} name={shown ? "eye-off" : "eye"} size={20} className="animate-scale-in" />
      </button>
    </div>
  );
}
export const Textarea = forwardRef(function Textarea({ className = "", rows = 4, ...p }, ref) {
  return <textarea ref={ref} rows={rows} className={`input ${className}`} {...p} />;
});
export function SearchInput({ value, onChange, placeholder = "Search", className = "" }) {
  return (
    <div className={`relative ${className}`}>
      <Icon
        name="search"
        size={18}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="input !pl-10"
      />
    </div>
  );
}

export function Checkbox({ checked, onChange, label, disabled, className = "" }) {
  return (
    <label
      className={`inline-flex min-h-[28px] cursor-pointer items-start gap-3 ${disabled ? "opacity-50" : ""} ${className}`}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 border-line bg-card text-on-primary transition peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-link peer-checked:[&>svg]:opacity-100">
        <Icon name="check" size={14} className="opacity-0 transition" />
      </span>
      {label && <span>{label}</span>}
    </label>
  );
}
export function RadioGroup({ value, onChange, options, name, className = "" }) {
  const id = useId();
  return (
    <div role="radiogroup" className={`grid gap-2 ${className}`}>
      {options.map((o) => (
        <label key={o.value} className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={name || id}
            className="peer sr-only"
            checked={value === o.value}
            onChange={() => onChange(o.value)}
          />
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-line bg-card transition peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-link peer-checked:[&>span]:scale-100">
            <span className="h-2.5 w-2.5 scale-0 rounded-full bg-primary transition" />
          </span>
          <span>
            {o.label}
            {o.hint && <span className="block text-sm text-muted">{o.hint}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}
export function Switch({ checked, onChange, label, ariaLabel, disabled }) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-3 ${disabled ? "opacity-50" : ""}`}>
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-primary" : "bg-line"}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-card shadow-sm transition-transform duration-200 ease-out ${checked ? "translate-x-5" : ""}`}
        />
      </button>
      {label && <span>{label}</span>}
    </label>
  );
}

function Listbox({ options, value, multi, onPick, searchable, close }) {
  const [q, setQ] = useState(""),
    ref = useRef(null);
  const shown = useMemo(
    () => (q ? options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : options),
    [options, q]
  );
  const isSel = (o) => (multi ? value.includes(o.value) : value === o.value);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex(isSel)));
  useEffect(() => {
    ref.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  useEffect(() => {
    (searchable ? ref.current?.querySelector("input") : ref.current)?.focus({ preventScroll: true });
  }, [searchable]);
  const key = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(shown.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(shown.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = shown[active];
      if (o) onPick(o, close);
    } else if (e.key === "Escape") close();
    else if (!searchable && e.key.length === 1) {
      const i = shown.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) setActive(i);
    }
  };
  return (
    <div ref={ref} onKeyDown={key} tabIndex={searchable ? -1 : 0} className="outline-none">
      {searchable && (
        <div className="p-2">
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            placeholder="Search…"
            className="input !min-h-[40px]"
            aria-label="Search options"
          />
        </div>
      )}
      <ul role="listbox" aria-multiselectable={multi || undefined} className="max-h-64 overflow-y-auto p-1.5">
        {shown.map((o, i) => (
          <li
            key={o.value}
            data-i={i}
            role="option"
            aria-selected={isSel(o)}
            onMouseEnter={() => setActive(i)}
            onClick={() => onPick(o, close)}
            className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-sm sm:min-h-[38px] ${o.hint ? "py-2" : ""} ${i === active ? "bg-panel" : ""} ${isSel(o) ? "text-link" : ""}`}
          >
            <span>
              <span className="block">{o.label}</span>
              {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
            </span>
            {isSel(o) && <Icon name="check" size={16} />}
          </li>
        ))}
        {!shown.length && <li className="px-3 py-3 text-sm text-muted">No matches</li>}
      </ul>
    </div>
  );
}
/** Custom dropdown. options: [{value,label,hint?,icon?}] */
export function Select({
  value,
  onChange,
  options,
  placeholder = "Select…",
  searchable = false,
  disabled,
  id,
  ariaLabel,
  className = "",
}) {
  const sel = options.find((o) => o.value === value);
  return (
    <Popover
      matchWidth
      sheetOnPhone
      sheetTitle={ariaLabel || placeholder}
      className="overflow-hidden"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          id={id}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={toggle}
          className={`input flex items-center justify-between gap-2 text-left ${className}`}
        >
          <span className={`flex min-w-0 flex-1 items-center gap-2.5 ${sel ? "" : "text-muted/70"}`}>
            {sel?.icon && <Icon name={sel.icon} size={18} className="shrink-0" />}
            <span className="truncate">{sel ? sel.label : placeholder}</span>
          </span>
          <Icon name="down" size={18} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    >
      {({ close }) => (
        <Listbox
          options={options}
          value={value}
          searchable={searchable}
          close={close}
          onPick={(o, c) => {
            onChange(o.value);
            c();
          }}
        />
      )}
    </Popover>
  );
}
export function MultiSelect({
  value = [],
  onChange,
  options,
  placeholder = "Select…",
  searchable = false,
  plain = false, // the choices as one line of text instead of chips
  disabled,
  id,
  ariaLabel,
}) {
  const labels = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  return (
    <Popover
      matchWidth
      sheetOnPhone
      sheetTitle={ariaLabel || placeholder}
      className="overflow-hidden"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          id={id}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={toggle}
          className="input flex items-center justify-between gap-2 text-left"
        >
          <span className={`flex min-w-0 flex-wrap gap-1 ${labels.length ? "" : "text-muted/70"}`}>
            {labels.length && plain
              ? labels.join(", ")
              : labels.length
                ? labels.map((l) => (
                    <span key={l} className="rounded-full bg-panel px-2 py-0.5 text-xs">
                      {l}
                    </span>
                  ))
                : placeholder}
          </span>
          <Icon name="down" size={18} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    >
      {({ close }) => (
        <Listbox
          multi
          options={options}
          value={value}
          searchable={searchable}
          close={close}
          onPick={(o) => onChange(value.includes(o.value) ? value.filter((x) => x !== o.value) : [...value, o.value])}
        />
      )}
    </Popover>
  );
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const pad = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

function Calendar({ value, onPick, min, max, close }) {
  const today = new Date(),
    todayISO = iso(today.getFullYear(), today.getMonth(), today.getDate());
  const base = value ? value.split("-").map(Number) : [today.getFullYear(), today.getMonth() + 1];
  const [y, setY] = useState(base[0]),
    [m, setM] = useState(base[1] - 1),
    [focus, setFocus] = useState(value || todayISO);
  const lead = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate();
  const go = (dm) => {
    const d = new Date(y, m + dm, 1);
    setY(d.getFullYear());
    setM(d.getMonth());
  };
  const off = (s) => (min && s < min) || (max && s > max);
  const move = (n) => {
    const [fy, fm, fd] = focus.split("-").map(Number);
    const d = new Date(fy, fm - 1, fd + n);
    setFocus(iso(d.getFullYear(), d.getMonth(), d.getDate()));
    setY(d.getFullYear());
    setM(d.getMonth());
  };
  const key = (e) => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (map[e.key]) {
      e.preventDefault();
      move(map[e.key]);
    } else if (e.key === "Enter" && !off(focus)) {
      e.preventDefault();
      onPick(focus);
      close();
    } else if (e.key === "Escape") close();
  };
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={0}
      onKeyDown={key}
      className="w-full p-3 outline-none sm:w-[19rem]"
      aria-label="Choose a date"
    >
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => go(-1)}
          className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"
        >
          <Icon name="left" size={18} />
        </button>
        <div className="flex items-center gap-1 text-base">
          {MONTHS[m]}
          <button
            type="button"
            aria-label="Previous year"
            onClick={() => setY(y - 1)}
            className="grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-panel"
          >
            <Icon name="minus" size={14} />
          </button>
          {y}
          <button
            type="button"
            aria-label="Next year"
            onClick={() => setY(y + 1)}
            className="grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-panel"
          >
            <Icon name="plus" size={14} />
          </button>
        </div>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => go(1)}
          className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"
        >
          <Icon name="right" size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-muted">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div role="grid" className="grid grid-cols-7 gap-y-1">
        {Array.from({ length: lead }).map((_, i) => (
          <div key={"b" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
          const s = iso(y, m, d),
            sel = s === value,
            dis = off(s);
          return (
            <button
              key={d}
              type="button"
              disabled={dis}
              aria-selected={sel}
              aria-label={fmtISO(s)}
              onClick={() => {
                onPick(s);
                close();
              }}
              className={`mx-auto grid h-10 w-10 place-items-center rounded-full text-sm transition sm:h-9 sm:w-9 ${sel ? "bg-primary text-on-primary" : s === todayISO ? "ring-1 ring-link" : "hover:bg-panel"} ${s === focus && !sel ? "bg-panel" : ""} disabled:opacity-30`}
            >
              {d}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm">
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-link hover:bg-panel"
          onClick={() => {
            if (!off(todayISO)) {
              onPick(todayISO);
              close();
            }
          }}
        >
          Today
        </button>
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-muted hover:bg-panel"
          onClick={() => {
            onPick("");
            close();
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
/** Custom date picker. value/onChange use "YYYY-MM-DD". */
export function DatePicker({
  value,
  onChange,
  placeholder = "Choose a date",
  min,
  max,
  disabled,
  id,
  ariaLabel,
  show = fmtISO,
}) {
  return (
    <Popover
      sheetOnPhone
      sheetTitle={ariaLabel || placeholder}
      matchWidth
      trigger={({ toggle, open }) => (
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={ariaLabel}
          onClick={toggle}
          className="input flex items-center justify-between gap-2 text-left"
        >
          <span className={value ? "" : "text-muted/70"}>{value ? show(value) : placeholder}</span>
          <Icon name="calendar" size={18} className="text-muted" />
        </button>
      )}
    >
      {({ close }) => <Calendar value={value} onPick={onChange} min={min} max={max} close={close} />}
    </Popover>
  );
}
/** Custom time picker. value/onChange use "HH:MM" (24h). */
export function TimePicker({ value, onChange, placeholder = "Choose a time", step = 5, disabled, id }) {
  const [h, m] = value ? value.split(":").map(Number) : [null, null];
  const hours = Array.from({ length: 24 }, (_, i) => i),
    mins = Array.from({ length: 60 / step }, (_, i) => i * step);
  return (
    <Popover
      sheetOnPhone
      sheetTitle={placeholder}
      matchWidth
      trigger={({ toggle, open }) => (
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={toggle}
          className="input flex items-center justify-between gap-2 text-left"
        >
          <span className={value ? "" : "text-muted/70"}>{value || placeholder}</span>
          <Icon name="clock" size={18} className="text-muted" />
        </button>
      )}
    >
      {({ close }) => (
        <div className="flex gap-2 p-3">
          {[
            [hours, h, (x) => onChange(`${pad(x)}:${pad(m ?? 0)}`)],
            [
              mins,
              m,
              (x) => {
                onChange(`${pad(h ?? 9)}:${pad(x)}`);
                close();
              },
            ],
          ].map(([list, cur, set], c) => (
            <ul
              key={c}
              className="max-h-56 flex-1 overflow-y-auto rounded-lg bg-panel/50 p-1"
              aria-label={c ? "Minutes" : "Hours"}
            >
              {list.map((x) => (
                <li key={x}>
                  <button
                    type="button"
                    onClick={() => set(x)}
                    className={`w-full rounded-md py-2 text-center text-sm transition hover:bg-panel ${cur === x ? "bg-primary text-on-primary hover:bg-primary" : ""}`}
                  >
                    {pad(x)}
                  </button>
                </li>
              ))}
            </ul>
          ))}
        </div>
      )}
    </Popover>
  );
}
/** Styled drop area. (The system file dialog itself always belongs to the operating system.) */
export function FileDropzone({
  onFiles,
  accept,
  multiple = true,
  disabled,
  hint,
  label = "Drop files here or tap to choose",
  slim = false,
}) {
  const [over, setOver] = useState(false),
    ref = useRef(null);
  const take = (list) => {
    const f = [...list];
    if (f.length) onFiles(multiple ? f : f.slice(0, 1));
  };
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onClick={() => !disabled && ref.current.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !disabled && (e.preventDefault(), ref.current.click())}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) take(e.dataTransfer.files);
      }}
      className={`grid cursor-pointer place-items-center border-dashed text-center ${slim ? "rounded-2xl border px-4 py-5" : "rounded-3xl border-2 px-6 py-8"} transition ${over ? "border-primary bg-tint" : "border-line hover:bg-panel/50"} ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      <Icon name="upload" size={slim ? 24 : 28} className={`mb-2 ${slim ? "text-fg" : "text-link"}`} />
      <p>{label}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      <input
        ref={ref}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
