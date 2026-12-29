"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { price, pricingRules } from "@/lib/core/pricing.js";
import { Button, EmptyState, Icon } from "@/components/ui/core";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, SearchInput, Switch } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { Tabs } from "@/components/ui/nav";
import { Item, Items } from "@/components/ui/rows";
import PageHead from "@/components/shell/PageHead";
import { naira } from "@/lib/format";
import { useAct } from "../useAct";
import PriceCalculator from "./PriceCalculator";
import { RULE_FIELDS, rulesForm, rulesFromForm, blankItem, asItem, sampleQty } from "@/lib/core/pricing-form.js";

const blank = blankItem;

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
  const number = (k, label, hint) => (
    <Field label={label} hint={hint}>
      {(a) =>
        label.includes("₦") ? (
          <MoneyInput {...a} value={form[k]} onChange={(v) => set({ [k]: v })} />
        ) : (
          <TextInput {...a} inputMode="decimal" value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
        )
      }
    </Field>
  );
  const editable = form && canEdit(form.division);

  return (
    <div>
      <PageHead
        title="Prices"
        sub="Quotes and online requests use this list"
        action={
          <>
            {canRules && (
              <Button
                variant="outline"
                size="sm"
                icon="cog"
                className="!border-card !bg-card"
                onClick={() => setRulesOpen(true)}
              >
                Price rules
              </Button>
            )}
            {canEdit(div) && (
              <Button size="sm" icon="plus" onClick={() => open(null)}>
                Add an item
              </Button>
            )}
          </>
        }
      />
      <div className="space-y-3.5">
        <SearchInput value={q} onChange={setQ} placeholder="Search items" className="search-pill lg:max-w-md" />
        {divisions.length > 1 && (
          <Tabs
            tabs={divisions.map((d) => ({ id: d.slug, label: d.name }))}
            value={div}
            onChange={setDiv}
            className="-mx-4 !max-w-[100vw] px-4 sm:mx-0 sm:!max-w-full sm:px-0"
          />
        )}
        {shown.length ? (
          <Items label="Items">
            {shown.map((it) => {
              const p = price(it, sampleQty(it), { rules });
              return (
                <Item
                  key={it.id}
                  onClick={() =>
                    canEdit(it.division) ? open(it) : setCalc({ item: it, qty: String(sampleQty(it)), opts: [] })
                  }
                  icon="quote"
                  title={it.name}
                  sub={`From ${Number(p.qty).toLocaleString("en-NG")}${it.unit ? ` ${it.unit}` : ""}`}
                  value={naira(p.unitPrice)}
                  status={it.active === false ? "Hidden" : null}
                  statusTone="warning"
                />
              );
            })}
          </Items>
        ) : (
          <EmptyState icon="quote" title={q ? "Nothing by that name" : "No prices yet"}>
            {q
              ? "Try a shorter word."
              : "Add an item with what it costs you and the profit you want. Quotes and new jobs then price themselves."}
          </EmptyState>
        )}
      </div>

      <Drawer
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? form.name || "Edit item" : "New item"}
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
          <div className="soft-fields space-y-4">
            <Field label="Item" required>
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
              {number(
                "materialPerUnit",
                "Materials per unit (₦)",
                "Paper, ink, blank items, or what the outside printer charges per unit"
              )}
              {number("labourPerUnit", "Labour per unit (₦)")}
              {number("setupCost", "Setup per job (₦)", "Design, plates, delivery: paid once per job")}
              {number("overheadPct", "Overheads (%)", `Leave empty to use the rule (${R.overheadPct}%)`)}
              {number("profitPct", "Profit (%)", `Leave empty to use the rule (${R.profitPct}%)`)}
              {number("marketPerUnit", "Market price per unit (₦)", "What others charge; for comparison only")}
              {number("minQty", "Smallest order")}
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
                  <MoneyInput
                    aria-label="Extra cost per unit"
                    className="!w-32"
                    value={o.costPerUnit}
                    placeholder="₦ per unit"
                    onChange={(typed) =>
                      set({
                        options: form.options.map((x, n) => (n === i ? { ...x, costPerUnit: typed } : x)),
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
        title="Price rules"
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
                      rules: rulesFromForm(rf),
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
                {(a) =>
                  label.includes("₦") ? (
                    <MoneyInput {...a} value={rf[k]} onChange={(v) => setRf({ ...rf, [k]: v })} />
                  ) : (
                    <TextInput
                      {...a}
                      inputMode="decimal"
                      value={rf[k]}
                      onChange={(e) => setRf({ ...rf, [k]: e.target.value })}
                    />
                  )
                }
              </Field>
            ))}
          </div>
          <div className="space-y-2">
            <p className="field-label">Unit price steps (used when the total is not rounded)</p>
            {rf.tiers.map((t, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="shrink-0 text-muted">Under ₦</span>
                <MoneyInput
                  aria-label="Under"
                  value={t.under}
                  placeholder="any price"
                  onChange={(typed) =>
                    setRf({ ...rf, tiers: rf.tiers.map((x, n) => (n === i ? { ...x, under: typed } : x)) })
                  }
                />
                <span className="shrink-0 text-muted">round to ₦</span>
                <MoneyInput
                  aria-label="Step"
                  value={t.step}
                  onChange={(typed) =>
                    setRf({ ...rf, tiers: rf.tiers.map((x, n) => (n === i ? { ...x, step: typed } : x)) })
                  }
                />
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
