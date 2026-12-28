"use client";
import { show } from "@/components/admin/jobs/TakePayment";

/** The big naira box of the money forms. `value` is the text with commas. */
export default function AmountInput({ value, onChange, ...field }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[1.75rem] font-bold">₦</span>
      <input
        {...field}
        className="input !min-h-[64px] !pl-[2.4rem] !text-[1.75rem] font-bold tabular-nums tracking-[-0.02em]"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(show(e.target.value))}
      />
    </div>
  );
}
