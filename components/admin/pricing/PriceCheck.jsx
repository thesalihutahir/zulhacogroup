"use client";
import { useState } from "react";
import { price } from "@/lib/core/pricing.js";
import { priceView } from "@/lib/core/pricing-form.js";
import { grouped, naira } from "@/lib/format";
import { Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Checkbox, Field, Switch, TextInput } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";

const digits = (v) => v.replace(/\D/g, "").slice(0, 7);
/** Width and height in feet. `value`: { w, h } as typed. */
export function SizeFields({ value, onChange }) {
  const box = (k, label) => (
    <Field label={label}>
      {(p) => (
        <TextInput
          {...p}
          inputMode="decimal"
          autoComplete="off"
          value={value?.[k] ?? ""}
          onChange={(e) =>
            onChange({
              ...value,
              [k]: e.target.value
                .replace(/,/g, ".")
                .replace(/[^\d.]/g, "")
                .slice(0, 6),
            })
          }
        />
      )}
    </Field>
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      {box("w", "Width (ft)")}
      {box("h", "Height (ft)")}
    </div>
  );
}
/** A size as typed, ready to send: { w: 6, h: 4 }, or undefined until both are there. */
export const sizeOf = (s) => (Number(s?.w) > 0 && Number(s?.h) > 0 ? { w: Number(s.w), h: Number(s.h) } : undefined);

export const blankCheck = (item) => ({
  qty: String(item?.sold === "size" ? 1 : item?.prices?.[0]?.from || 1),
  size: { w: "", h: "" },
  options: [],
  urgent: false,
  design: "",
});

/** How many, the size, extras and urgent; the price follows. Controlled: `v` as blankCheck gives it. */
export function PriceAsk({ item, rules, v, set, design = false }) {
  const p = price(item, v.qty, { ...v, design: Number(v.design) || 0, rules }),
    view = priceView(p);
  return (
    <div className="space-y-3">
      <section className="rounded-hero bg-band p-6 text-on-band" aria-live="polite">
        {p.jobTotal > 0 ? (
          <dl className="divide-y divide-white/15">
            {view.rows.map((r) => (
              <div key={r.label} className="flex items-baseline justify-between gap-3 py-3 first:pt-0">
                <dt className="text-sm text-on-band/80">{r.label}</dt>
                <dd className="text-right text-[15px] font-semibold tabular-nums">{r.value}</dd>
              </div>
            ))}
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 pt-3.5">
              <dt className="text-[15px] text-on-band/80">Customer pays</dt>
              <dd className="text-[34px] font-bold leading-tight tracking-[-0.04em] tabular-nums">{view.total}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-on-band/80">
            {item.sold === "size" ? "Type the size and how many to see the price." : "Type how many to see the price."}
          </p>
        )}
      </section>
      <section className="soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm sm:p-6">
        {item.sold === "size" && <SizeFields value={v.size} onChange={(size) => set({ size })} />}
        <Field label="How many?" error={view.warning}>
          {(a) => (
            <TextInput
              {...a}
              inputMode="numeric"
              autoComplete="off"
              value={v.qty ? grouped(v.qty) : ""}
              onChange={(e) => set({ qty: digits(e.target.value) })}
            />
          )}
        </Field>
        {item.options.map((o, i) => (
          <Checkbox
            key={i}
            className="flex"
            checked={v.options.includes(i)}
            onChange={(on) => set({ options: on ? [...v.options, i] : v.options.filter((x) => x !== i) })}
            label={`${o.label}, ${naira(o.price)} each`}
          />
        ))}
        <div className="flex items-center justify-between gap-3">
          <span>Needed in under 48 hours</span>
          <Switch checked={v.urgent} onChange={(urgent) => set({ urgent })} ariaLabel="Needed in under 48 hours" />
        </div>
        {design && (
          <Field label="Design fee (₦)" hint="Only when we make the design.">
            {(a) => <MoneyInput {...a} value={v.design} onChange={(x) => set({ design: x })} />}
          </Field>
        )}
      </section>
    </div>
  );
}

/** Prices for people who do not set them: what a customer would pay, and a job with it in one tap. */
export default function PriceCheck({ item, rules, canStart }) {
  const [v, setV] = useState(() => blankCheck(item));
  const q = new URLSearchParams({ division: item.division, item: item.id, qty: v.qty || "1" }),
    size = sizeOf(v.size);
  if (size) q.set("size", `${size.w}x${size.h}`);
  if (v.options.length) q.set("extras", v.options.join("."));
  return (
    <div className="pb-24 sm:pb-0">
      <PriceAsk item={item} rules={rules} v={v} set={(x) => setV((p) => ({ ...p, ...x }))} />
      {canStart && (
        <StickyBar>
          <Button size="lg" className="flex-1" href={`/admin/jobs/new?${q}`}>
            Start a job with this
          </Button>
        </StickyBar>
      )}
    </div>
  );
}
