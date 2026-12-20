"use client";
import { useState } from "react";
import { price } from "@/lib/core/pricing.js";
import { naira } from "@/lib/format";
import { Field, TextInput, Checkbox, Switch } from "@/components/ui/forms";
import { priceView } from "@/lib/core/pricing-form.js";

/** Quantity, extras and the worked-out price for one product. Controlled: the parent keeps qty and chosen options. */
export default function PriceCalculator({ item, qty, setQty, chosen, setChosen, rules, extra, setExtra }) {
  const [own, setOwn] = useState({ urgent: false, design: "" });
  const x = extra || own,
    setX = setExtra || setOwn;
  const p = price(item, qty, { options: chosen, rules, urgent: x.urgent, design: Number(x.design) || 0 });
  const v = priceView(p);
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
      <Switch
        checked={!!x.urgent}
        onChange={(v) => setX({ ...x, urgent: v })}
        label="Urgent: needed in under 48 hours"
      />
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
            {v.rows.map((r) => (
              <div key={r.label} className="flex justify-between gap-3">
                <span className="text-muted">{r.label}</span>
                <span className="tabular-nums">{r.value}</span>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-line pt-1">
              <span className="text-muted">Our cost</span>
              <span className="tabular-nums">{v.cost}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">{v.profitLabel}</span>
              <span className="tabular-nums">{v.profit}</span>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3 border-t border-line pt-3">
            <span>
              Price to customer
              <span className="block text-xs text-muted">{v.each}</span>
            </span>
            <span className="text-xl font-semibold tabular-nums">{v.total}</span>
          </div>
          {v.design && (
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-muted">Design (its own line)</span>
              <span className="tabular-nums">{v.design}</span>
            </div>
          )}
          <div className="mt-2 space-y-1 border-t border-line pt-2 text-xs text-muted">
            <p>{v.floor}</p>
            <p>{v.deposit}</p>
          </div>
          {v.market && <p className="mt-2 text-xs text-muted">{v.market}</p>}
          {v.warnings.map((w) => (
            <p key={w} className="mt-2 rounded-row bg-warning-bg px-3 py-2 text-warning-fg">
              {w}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
