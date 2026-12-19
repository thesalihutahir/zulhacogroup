"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { price, pricingRules } from "@/lib/core/pricing.js";
import { naira } from "@/lib/format";
import { Button, EmptyState, Icon } from "@/components/ui/core";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, SearchInput, Switch } from "@/components/ui/forms";
import { useAct } from "../useAct";
import PriceCalculator from "./PriceCalculator";

const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
const opt = (v) => (String(v ?? "").trim() === "" ? null : num(v));
/** Rules form: every field as text, tiers as three rows. */
const RULE_FIELDS = [
  ["overheadPct", "Overheads (%)", "Added on top of the job cost for rent, power and data."],
  ["profitPct", "Profit (%)", "Added on top of cost plus overheads."],
  ["floorPct", "Lowest price: job cost plus (%)", "Either director may lower a price down to this. Below it needs both directors and a reason."],
  ["marketFlagPct", "Warn when above market by (%)", "The price is flagged, never cut automatically."],
  ["minMarginPct", "Warn when profit is below (% of price)", "Leave empty for no warning."],
  ["roundTotalTo", "Round the job total up to (₦)", "0 rounds the unit price by the steps below instead."],
  ["urgentPct", "Urgent jobs, under 48 hours (+%)", ""],
  ["designMin", "Smallest design fee (₦)", "Design is always its own line."],
  ["quoteValidDays", "Quotes are valid for (days)", ""],
  ["depositPct", "Deposit before any supplier is paid (%)", ""],
  ["fullUpfrontUnder", "Paid in full first when the job is under (₦)", ""],
];
const rulesForm = (saved) => {
  const r = pricingRules(saved);
  return {
    ...Object.fromEntries(RULE_FIELDS.map(([k]) => [k, r[k] === null ? "" : String(r[k])])),
    tiers: r.unitTiers.map((t) => ({ under: t.under === null ? "" : String(t.under), step: String(t.step) })),
  };
};
const blank = (division) => ({
  name: "",
  division,
  category: "",
  unit: "pcs",
  materialPerUnit: "",
  labourPerUnit: "",
  setupCost: "",
  overheadPct: "",
  profitPct: "",
  marketPerUnit: "",
  minQty: "",
  options: [],
  notes: "",
  active: true,
});
const asItem = (f) => ({
  name: f.name.trim(),
  division: f.division,
  category: f.category.trim(),
  unit: f.unit.trim() || "pcs",
  materialPerUnit: num(f.materialPerUnit),
  labourPerUnit: num(f.labourPerUnit),
  setupCost: num(f.setupCost),
  overheadPct: opt(f.overheadPct),
  profitPct: opt(f.profitPct),
  marketPerUnit: String(f.marketPerUnit ?? "").trim() === "" ? null : num(f.marketPerUnit),
  minQty: Math.round(num(f.minQty)),
  options: f.options
    .filter((o) => String(o.label).trim())
    .map((o) => ({ label: o.label.trim(), costPerUnit: num(o.costPerUnit) })),
  notes: f.notes,
  active: f.active,
});
const sampleQty = (it) => Math.max(it.minQty || 0, 100);

export default function PricingView({ items, divisions, editDivisions, rules, canRules }) {
  const { busy, run } = useAct();
  const [q, setQ] = useState(""),
    [div, setDiv] = useState(divisions[0]?.slug || ""),
    [form, setForm] = useState(null),
    [tryQty, setTryQty] = useState("100"),
    [tryOpts, setTryOpts] = useState([]),
    [calc, setCalc] = useState(null),
    [rulesOpen, setRulesOpen] = useState(false),
    [rf, setRf] = useState(() => rulesForm(rules));
  const R = pricingRules(rules);
  const canEdit = (d) => editDivisions === null || editDivisions.includes(d);
  const shown = useMemo(
    () =>
      items.filter(
        (i) => i.division === div && (!q || `${i.name} ${i.category}`.toLowerCase().includes(q.toLowerCase()))
      ),
    [items, div, q]
  );
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const open = (it) => {
    setForm(
      it
        ? {
            ...blank(it.division),
            ...it,
            marketPerUnit: it.marketPerUnit ?? "",
            options: (it.options || []).map((o) => ({ ...o })),
          }
        : blank(div)
    );
    setTryQty(String(it ? sampleQty(it) : 100));
    setTryOpts([]);
  };
  const save = () =>
    run(() => post("/api/admin/pricing", { action: "item.save", id: form.id, item: asItem(form) }), "Saved.").then(
      (r) => r && setForm(null)
    );
  const remove = () =>
    run(() => post("/api/admin/pricing", { action: "item.delete", id: form.id }), "Removed.").then(
      (r) => r && setForm(null)
    );
  const money = (k, label, hint) => (
    <Field label={label} hint={hint}>
      {(a) => <TextInput {...a} inputMode="decimal" value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />}
    </Field>
  );
  const editable = form && canEdit(form.division);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {divisions.length > 1 && (
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-full bg-card p-1 shadow-sm">
            {divisions.map((d) => (
              <button
                key={d.slug}
                onClick={() => setDiv(d.slug)}
                className={`rounded-full px-4 py-1.5 text-sm ${div === d.slug ? "bg-deep text-on-band" : ""}`}
              >
                {d.name}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex gap-2">
          {canRules && (
            <Button variant="soft" size="sm" icon="cog" onClick={() => setRulesOpen(true)}>
              Rules
            </Button>
          )}
          {canEdit(div) && (
            <Button size="sm" icon="plus" onClick={() => open(null)}>
              Add product
            </Button>
          )}
        </div>
      </div>
      <SearchInput value={q} onChange={setQ} placeholder="Search products" />
      {shown.length ? (
        <ul className="space-y-2">
          {shown.map((it) => {
            const p = price(it, sampleQty(it), { rules });
            return (
              <li key={it.id}>
                <button
                  onClick={() =>
                    canEdit(it.division) ? open(it) : setCalc({ item: it, qty: String(sampleQty(it)), opts: [] })
                  }
                  className="flex w-full items-center justify-between gap-3 rounded-card bg-card p-4 text-left shadow-sm"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {it.name}
                      {!it.active && <span className="ml-2 text-sm font-normal text-muted">Hidden</span>}
                    </span>
                    <span className="block text-sm text-muted">
                      {it.category ? `${it.category} · ` : ""}cost {naira(p.perUnitCost)} per {it.unit} · profit{" "}
                      {p.profitPct}%
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">{naira(p.total)}</span>
                    <span className="block text-xs text-muted">
                      for {p.qty} {it.unit}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon="coins" title="No products priced yet">
          Add a product with what it costs you per unit and the profit you want. Quotes can then be priced in one tap.
        </EmptyState>
      )}

      <Drawer
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit product" : "New product"}
        width="sm:max-w-lg"
        footer={
          editable && (
            <div className="flex justify-between gap-2">
              {form?.id ? (
                <Button variant="ghost" onClick={remove} disabled={busy}>
                  Remove
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setForm(null)}>
                  Cancel
                </Button>
                <Button onClick={save} disabled={busy || form?.name.trim().length < 2}>
                  Save
                </Button>
              </div>
            </div>
          )
        }
      >
        {form && (
          <div className="space-y-4">
            <Field label="Product or service" required>
              {(a) => (
                <TextInput
                  {...a}
                  value={form.name}
                  onChange={(e) => set({ name: e.target.value })}
                  placeholder="Branded jotter (A5)"
                />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Division">
                {(a) => (
                  <Select
                    {...a}
                    value={form.division}
                    onChange={(v) => set({ division: v })}
                    options={divisions.filter((d) => canEdit(d.slug)).map((d) => ({ value: d.slug, label: d.name }))}
                    ariaLabel="Division"
                  />
                )}
              </Field>
              <Field label="Counted in" hint="pcs, copies, sq ft…">
                {(a) => <TextInput {...a} value={form.unit} onChange={(e) => set({ unit: e.target.value })} />}
              </Field>
            </div>
            <Field label="Group" hint="Optional, such as Printed materials or Souvenirs">
              {(a) => <TextInput {...a} value={form.category} onChange={(e) => set({ category: e.target.value })} />}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {money(
                "materialPerUnit",
                "Materials per unit (₦)",
                "Paper, ink, blank items, or what the outside printer charges per unit"
              )}
              {money("labourPerUnit", "Labour per unit (₦)")}
              {money("setupCost", "Setup per job (₦)", "Design, plates, delivery: paid once per job")}
              {money("overheadPct", "Overheads (%)", `Leave empty to use the rule (${R.overheadPct}%)`)}
              {money("profitPct", "Profit (%)", `Leave empty to use the rule (${R.profitPct}%)`)}
              {money("marketPerUnit", "Market price per unit (₦)", "What others charge; for comparison only")}
              {money("minQty", "Smallest order")}
            </div>
            <div className="space-y-2">
              <p className="field-label">Extras the customer can choose</p>
              {form.options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <TextInput
                    aria-label="Extra"
                    value={o.label}
                    placeholder="Gold foil logo"
                    onChange={(e) =>
                      set({ options: form.options.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)) })
                    }
                  />
                  <TextInput
                    aria-label="Extra cost per unit"
                    className="!w-32"
                    inputMode="decimal"
                    value={o.costPerUnit}
                    placeholder="₦ per unit"
                    onChange={(e) =>
                      set({
                        options: form.options.map((x, n) => (n === i ? { ...x, costPerUnit: e.target.value } : x)),
                      })
                    }
                  />
                  <button
                    aria-label="Remove extra"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-tint"
                    onClick={() => set({ options: form.options.filter((_, n) => n !== i) })}
                  >
                    <Icon name="x" size={16} />
                  </button>
                </div>
              ))}
              <Button
                variant="soft"
                size="sm"
                icon="plus"
                onClick={() => set({ options: [...form.options, { label: "", costPerUnit: "" }] })}
              >
                Add extra
              </Button>
            </div>
            <Field label="Notes">
              {(a) => <Textarea {...a} rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />}
            </Field>
            <Switch checked={form.active} onChange={(v) => set({ active: v })} label="Offer this in quotes" />
            <div className="border-t border-line pt-4">
              <p className="mb-2 font-medium">Try it</p>
              <PriceCalculator
                item={asItem(form)}
                qty={tryQty}
                setQty={setTryQty}
                chosen={tryOpts}
                setChosen={setTryOpts}
                rules={rules}
              />
            </div>
          </div>
        )}
      </Drawer>

      <Modal open={!!calc} onClose={() => setCalc(null)} title={calc?.item.name}>
        {calc && (
          <PriceCalculator
            item={calc.item}
            qty={calc.qty}
            setQty={(v) => setCalc({ ...calc, qty: v })}
            chosen={calc.opts}
            setChosen={(v) => setCalc({ ...calc, opts: v })}
            rules={rules}
          />
        )}
      </Modal>

      <Modal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        title="Pricing rules"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRulesOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                run(
                  () =>
                    post("/api/admin/pricing", {
                      action: "rules.save",
                      rules: {
                        ...Object.fromEntries(RULE_FIELDS.map(([k]) => [k, num(rf[k])])),
                        minMarginPct: opt(rf.minMarginPct),
                        quoteValidDays: Math.max(1, Math.round(num(rf.quoteValidDays))),
                        unitTiers: rf.tiers.map((t) => ({ under: opt(t.under), step: Math.max(1, num(t.step)) })),
                      },
                    }),
                  "Rules saved."
                ).then((r) => r && setRulesOpen(false))
              }
            >
              Save
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">
            These start as the directors&apos; draft rules. Price = job cost + overheads, then profit on top. A
            product&apos;s own overheads or profit, when filled in, win over these.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {RULE_FIELDS.map(([k, label, hint]) => (
              <Field key={k} label={label} hint={hint || undefined}>
                {(a) => (
                  <TextInput
                    {...a}
                    inputMode="decimal"
                    value={rf[k]}
                    onChange={(e) => setRf({ ...rf, [k]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </div>
          <div className="space-y-2">
            <p className="field-label">Unit price steps (used when the total is not rounded)</p>
            {rf.tiers.map((t, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="shrink-0 text-muted">Under ₦</span>
                <TextInput
                  aria-label="Under"
                  inputMode="numeric"
                  value={t.under}
                  placeholder="any price"
                  onChange={(e) => setRf({ ...rf, tiers: rf.tiers.map((x, n) => (n === i ? { ...x, under: e.target.value } : x)) })}
                />
                <span className="shrink-0 text-muted">round to ₦</span>
                <TextInput
                  aria-label="Step"
                  inputMode="numeric"
                  value={t.step}
                  onChange={(e) => setRf({ ...rf, tiers: rf.tiers.map((x, n) => (n === i ? { ...x, step: e.target.value } : x)) })}
                />
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
