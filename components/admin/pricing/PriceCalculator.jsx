"use client";
import { useState } from "react";
import { price } from "@/lib/core/pricing.js";
import { naira } from "@/lib/format";
import { Field, TextInput, Checkbox, Switch } from "@/components/ui/forms";

const ROWS = [
  ["materials", "Materials"],
  ["labour", "Labour"],
  ["options", "Extras"],
  ["setup", "Setup"],
  ["overheads", "Overheads"],
  ["urgent", "Urgent (under 48 hours)"],
];

/** Quantity, extras and the worked-out price for one product. Controlled: the parent keeps qty and chosen options. */
export default function PriceCalculator({ item, qty, setQty, chosen, setChosen, rules, extra, setExtra }) {
  const [own, setOwn] = useState({ urgent: false, design: "" });
  const x = extra || own,
    setX = setExtra || setOwn;
  const p = price(item, qty, { options: chosen, rules, urgent: x.urgent, design: Number(x.design) || 0 });
  return (
    <div className="space-y-3">
      <Field label={`Quantity (${item.unit || "units"})`}>
        {(a) => (
          <TextInput
            {...a}
            inputMode="numeric"
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))}
          />
        )}
      </Field>
      {(item.options || []).length > 0 && (
        <div className="space-y-1">
          <p className="field-label">Extras</p>
          {item.options.map((o, i) => (
            <Checkbox
              key={i}
              className="flex"
              checked={chosen.includes(i)}
              onChange={(v) => setChosen(v ? [...chosen, i] : chosen.filter((x) => x !== i))}
              label={`${o.label} (+${naira(o.costPerUnit)} each)`}
            />
          ))}
        </div>
      )}
      <Switch checked={!!x.urgent} onChange={(v) => setX({ ...x, urgent: v })} label="Urgent: needed in under 48 hours" />
      <Field label="Design fee (₦)" hint="Leave empty when the customer brings a ready design. Added as its own line.">
        {(a) => (
          <TextInput
            {...a}
            inputMode="numeric"
            value={x.design}
            onChange={(e) => setX({ ...x, design: e.target.value.replace(/\D/g, "") })}
          />
        )}
      </Field>
      {p.qty > 0 && (
        <div className="rounded-card bg-tint p-4 text-sm">
          <div className="space-y-1">
            {ROWS.filter(([k]) => p.breakdown[k]).map(([k, l]) => (
              <div key={k} className="flex justify-between gap-3">
                <span className="text-muted">{l}</span>
                <span className="tabular-nums">{naira(p.breakdown[k])}</span>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-line pt-1">
              <span className="text-muted">Our cost</span>
              <span className="tabular-nums">{naira(p.cost)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Profit ({p.marginPct}% of the price)</span>
              <span className="tabular-nums">{naira(p.profit)}</span>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3 border-t border-line pt-3">
            <span>
              Price to customer
              <span className="block text-xs text-muted">
                {naira(p.unitPrice)} each × {p.qty}
              </span>
            </span>
            <span className="text-xl font-semibold tabular-nums">{naira(p.total)}</span>
          </div>
          {p.designFee > 0 && (
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-muted">Design (its own line)</span>
              <span className="tabular-nums">{naira(p.designFee)}</span>
            </div>
          )}
          <div className="mt-2 space-y-1 border-t border-line pt-2 text-xs text-muted">
            <p>
              Lowest price: {naira(p.floor)} ({naira(p.floorUnit)} each). Only a director may go lower than the list
              price, and only both directors, with a reason, below this.
            </p>
            <p>
              {p.deposit >= p.jobTotal
                ? `Paid in full before work starts: ${naira(p.jobTotal)}.`
                : `Deposit before any supplier is paid: ${naira(p.deposit)} of ${naira(p.jobTotal)}.`}
            </p>
          </div>
          {p.market !== null && (
            <p className="mt-2 text-xs text-muted">
              Market price for this quantity: {naira(p.market)} ({p.vsMarketPct > 0 ? "+" : ""}
              {p.vsMarketPct}%)
            </p>
          )}
          {p.warnings.map((w) => (
            <p key={w} className="mt-2 rounded-row bg-warning-bg px-3 py-2 text-warning-fg">
              {w}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
