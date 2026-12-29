"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { ruleExample, ruleGroups } from "@/lib/core/pricing-form.js";
import { moneyValue, plainMoney } from "@/lib/format";
import { Button } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import { TextInput } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { Head, Item, Items } from "@/components/ui/rows";
import { useAct } from "../useAct";

/** The price rules, a line each. Tap one to change its number. */
export default function PriceRules({ rules }) {
  const { busy, run } = useAct();
  const [r, setR] = useState(null), // the rule being changed
    [v, setV] = useState("");
  const n = moneyValue(v),
    wrong = v === "" || n < (r?.min || 0) || n > (r?.max ?? Infinity);
  const save = async (e) => {
    e.preventDefault();
    if (wrong) return;
    if (await run(() => post("/api/admin/pricing", { action: "rules.save", rules: { [r.key]: n } }))) setR(null);
  };
  const example = r && !wrong ? ruleExample(r, v) : "";
  return (
    <div className="max-w-2xl">
      {ruleGroups(rules).map((g, i) => (
        <section key={g.title}>
          <Head title={g.title} className={i ? "" : "!mt-0"} />
          <Items label={g.title}>
            {g.rows.map((x) => (
              <Item
                key={x.key}
                title={x.title}
                sub={x.sub}
                value={x.shown}
                onClick={() => {
                  setR(x);
                  setV(plainMoney(x.value));
                }}
              />
            ))}
          </Items>
        </section>
      ))}
      <Modal open={!!r} onClose={() => setR(null)} title={r?.title} size="sm">
        {r && (
          <form onSubmit={save} noValidate className="soft-fields space-y-4">
            <p className="text-muted">{r.help}</p>
            {r.kind === "money" ? (
              <MoneyInput big aria-label={r.title} value={v} onChange={setV} />
            ) : (
              <div className="relative">
                <TextInput
                  aria-label={`${r.title}, ${r.kind === "days" ? "days" : "percent"}`}
                  inputMode={r.kind === "days" ? "numeric" : "decimal"}
                  autoComplete="off"
                  className="!min-h-[64px] !text-[1.75rem] font-bold tabular-nums tracking-[-0.02em]"
                  value={v}
                  onChange={(e) => setV(e.target.value.replace(r.kind === "days" ? /\D/g : /[^\d.]/g, "").slice(0, 6))}
                />
                <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-xl font-semibold text-muted">
                  {r.kind === "days" ? (n === 1 ? "day" : "days") : "%"}
                </span>
              </div>
            )}
            {example && (
              <p aria-live="polite" className="tabular-nums">
                {example}
              </p>
            )}
            <Button type="submit" block loading={busy} disabled={wrong}>
              Save
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
