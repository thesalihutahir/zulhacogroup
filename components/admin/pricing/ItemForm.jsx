"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { suggestedPrice } from "@/lib/core/pricing.js";
import { MAX_PICTURES, asItem, blankItem, gain, itemProblem } from "@/lib/core/pricing-form.js";
import { grouped, moneyValue, naira, plainMoney } from "@/lib/format";
import { Button, Icon } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Field, Select, Switch, TextInput } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { Choice, Hint } from "../jobs/parts";
import PicturePicker from "../PicturePicker";
import { useAct } from "../useAct";

const CARD = "soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm sm:p-6";
const ROW = "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-2.5";
/** An extra needs room for its name. */
const EXTRA = "grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_44px] items-center gap-2.5";
const digits = (v) => v.replace(/\D/g, "").slice(0, 8);

const Add = ({ children, onClick }) => (
  <button type="button" onClick={onClick} className="btn-quiet !min-h-[44px] !px-4 !text-sm">
    <Icon name="plus" size={18} />
    {children}
  </button>
);
const Cross = ({ label, onClick }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-tint"
  >
    <Icon name="cross" size={16} />
  </button>
);
const Gain = ({ g }) =>
  g && <p className={`px-1 text-[13px] font-medium ${g.ok ? "text-success-fg" : "text-warning-fg"}`}>{g.text}</p>;

/** A saved item as the boxes hold it. */
const asForm = (it) => ({
  ...it,
  cost: plainMoney(it.cost),
  prices: it.prices.length
    ? it.prices.map((p) => ({ from: String(p.from), each: plainMoney(p.each) }))
    : [{ from: "1", each: "" }],
  options: it.options.map((o) => ({ label: o.label, price: plainMoney(o.price) })),
  group: it.group || "",
  images: it.images || [],
});

/** One item of the price list, new or saved. `groups`: the website pages it can show on. `onSaved(id)`; `onDirty`: typed in or not. */
export default function ItemForm({ item, division, groups = [], rules, onSaved, onDirty, onRemove, removing }) {
  const { busy, run } = useAct();
  const [f, setF] = useState(() => (item ? asForm(item) : blankItem(division))),
    // One plain price until they ask for cheaper bigger orders, or a smallest order is set.
    [table, setTable] = useState(!!item && (item.prices.length > 1 || item.prices[0]?.from > 1)),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false);
  const set = (patch) => {
    setF((p) => ({ ...p, ...patch }));
    setError("");
    onDirty(true);
  };
  const change = (k, i, patch) => set({ [k]: f[k].map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const drop = (k, i) => set({ [k]: f[k].filter((_, n) => n !== i) });
  const size = f.sold === "size",
    each = size ? "a sq ft" : "each",
    suggested = f.prices.some((p) => p.each) ? 0 : suggestedPrice(moneyValue(f.cost), rules);

  async function save(e) {
    e.preventDefault();
    const it = asItem(f),
      wrong = itemProblem(it, groups);
    if (wrong) return setError(wrong);
    const r = await run(() => post("/api/admin/pricing", { action: "item.save", id: item?.id, item: f }), "Saved.");
    if (r) {
      onDirty(false);
      onSaved(r.id);
    }
  }
  return (
    <form onSubmit={save} noValidate className="space-y-3 pb-24 sm:pb-0">
      <div className={CARD}>
        <Field label="Name">
          {(a) => (
            <TextInput
              {...a}
              value={f.name}
              maxLength={120}
              placeholder={size ? "Flex banner" : "A5 flyer, both sides"}
              onChange={(e) => set({ name: e.target.value })}
            />
          )}
        </Field>
        {!item && (
          <div>
            <p className="field-label">Sold</p>
            <Choice
              label="Sold"
              soft
              value={f.sold}
              onChange={(sold) => set({ sold })}
              options={[
                { value: "number", label: "By number" },
                { value: "size", label: "By size" },
              ]}
            />
          </div>
        )}
        {table ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="item-cost">What it costs us, {each}</label>
              <div className="w-[120px] shrink-0">
                <MoneyInput sign id="item-cost" value={f.cost} onChange={(cost) => set({ cost })} />
              </div>
            </div>
            <div className="space-y-2.5 border-t border-line/60 pt-4">
              <div className={`${ROW} text-[15px] font-medium`} aria-hidden="true">
                <span>{size ? "From (sq ft)" : "From"}</span>
                <span>Price {each}</span>
              </div>
              {f.prices.map((p, i) => (
                <div key={i} className="space-y-1.5">
                  <div className={ROW}>
                    <TextInput
                      aria-label={`Price ${i + 1}, from`}
                      inputMode="numeric"
                      autoComplete="off"
                      value={p.from ? grouped(p.from) : ""}
                      onChange={(e) => change("prices", i, { from: digits(e.target.value) })}
                    />
                    <MoneyInput
                      sign
                      aria-label={`Price ${i + 1}, ${each}, in naira`}
                      value={p.each}
                      onChange={(x) => change("prices", i, { each: x })}
                    />
                    {f.prices.length > 1 && <Cross label={`Remove price ${i + 1}`} onClick={() => drop("prices", i)} />}
                  </div>
                  <Gain g={gain(p.each, f.cost, f.sold)} />
                </div>
              ))}
              {f.prices.length < 10 && (
                <Add onClick={() => set({ prices: [...f.prices, { from: "", each: "" }] })}>Add a quantity</Add>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label={size ? "Costs us, a sq ft" : "Costs us, each"}>
                {(a) => (
                  <MoneyInput
                    sign
                    {...a}
                    placeholder="If you know it"
                    value={f.cost}
                    onChange={(cost) => set({ cost })}
                  />
                )}
              </Field>
              <Field label={size ? "Price, a sq ft" : "Price each"}>
                {(a) => (
                  <MoneyInput
                    sign
                    {...a}
                    placeholder="0"
                    value={f.prices[0].each}
                    onChange={(x) => change("prices", 0, { each: x })}
                  />
                )}
              </Field>
            </div>
            {suggested > 0 ? (
              <button
                type="button"
                onClick={() => change("prices", 0, { each: plainMoney(suggested) })}
                className="press flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl bg-info-bg px-4 text-left text-[15px] text-info-fg"
              >
                <span>
                  Suggested price <b className="font-semibold tabular-nums">{naira(suggested)}</b>
                </span>
                <b className="font-semibold">Use it</b>
              </button>
            ) : (
              <Gain g={gain(f.prices[0].each, f.cost, f.sold)} />
            )}
          </>
        )}
        <div className="border-t border-line/60 pt-2">
          {!table && (
            <Add
              onClick={() => {
                setTable(true);
                set({ prices: [...f.prices, { from: "", each: "" }] });
              }}
            >
              Cheaper for bigger orders
            </Add>
          )}
          {f.options.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <p className="text-[15px] font-medium">Extras, price for each piece</p>
              {f.options.map((o, i) => (
                <div key={i} className={EXTRA}>
                  <TextInput
                    aria-label={`Extra ${i + 1}`}
                    placeholder="Folding"
                    maxLength={80}
                    value={o.label}
                    onChange={(e) => change("options", i, { label: e.target.value })}
                  />
                  <MoneyInput
                    sign
                    aria-label={`Extra ${i + 1}, price each, in naira`}
                    placeholder="0"
                    value={o.price}
                    onChange={(x) => change("options", i, { price: x })}
                  />
                  <Cross label={`Remove extra ${i + 1}`} onClick={() => drop("options", i)} />
                </div>
              ))}
            </div>
          )}
          {f.options.length < 20 && (
            <Add onClick={() => set({ options: [...f.options, { label: "", price: "" }] })}>
              {f.options.length ? "Add an extra" : "Extras, such as gold foil"}
            </Add>
          )}
        </div>
      </div>
      <div className={CARD}>
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug">Customers can order this online</span>
            <span className="block text-[13px] text-muted">Shows on the website with an order button</span>
          </span>
          <Switch
            checked={f.online}
            onChange={(online) => set({ online })}
            ariaLabel="Customers can order this online"
          />
        </div>
        {f.online && groups.length > 0 && (
          <Field label="Where customers find it">
            {(a) => (
              <Select
                {...a}
                value={f.group}
                onChange={(group) => set({ group })}
                options={groups.map((g) => ({ value: g.slug, label: g.title }))}
                ariaLabel="Where customers find it"
                placeholder="Choose a page"
              />
            )}
          </Field>
        )}
        {f.online && (
          <PicturePicker
            label="Sample pictures"
            hint="The first one shows on the website’s card."
            folder="products"
            max={MAX_PICTURES}
            value={f.images}
            onChange={(images) => set({ images })}
            onBusy={setSending}
          />
        )}
      </div>
      {item && <Hint className="px-1">Old quotes keep their old price.</Hint>}
      {error && (
        <p role="alert" className="rounded-card bg-danger-bg p-4 text-danger-fg">
          {error}
        </p>
      )}
      <StickyBar>
        {item && (
          <Button
            type="button"
            variant="ghost"
            className="hidden !text-danger-fg lg:mr-auto lg:inline-flex"
            disabled={busy || removing}
            onClick={onRemove}
          >
            Remove
          </Button>
        )}
        <Button type="submit" className="flex-1 sm:ml-auto sm:flex-none" loading={busy} disabled={sending}>
          {item ? "Save price" : "Save"}
        </Button>
      </StickyBar>
    </form>
  );
}
