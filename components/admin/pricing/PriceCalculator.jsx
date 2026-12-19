"use client";
import { price } from "@/lib/core/pricing.js";
import { naira } from "@/lib/format";
import { Field, TextInput, Checkbox } from "@/components/ui/forms";

const ROWS = [
  ["materials", "Materials"],
  ["labour", "Labour"],
  ["options", "Extras"],
  ["setup", "Setup"],
  ["overheads", "Overheads"],
];

/** Quantity, extras and the worked-out price for one product. Controlled: the parent keeps qty and chosen options. */
export default function PriceCalculator({ item, qty, setQty, chosen, setChosen, rules }) {
  const p = price(item, qty, { options: chosen, rules });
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
