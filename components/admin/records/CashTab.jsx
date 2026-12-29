"use client";
import { useState } from "react";
import { Button, DataTable, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select, DatePicker } from "@/components/ui/forms";
import { useRecords, Amount, num, kn, nn, METHODS, CATEGORIES, Day, useMayEdit } from "./parts";

const place = (v) => METHODS.find((m) => m.value === v)?.label || v;

export default function CashTab({ moves, balances, divisions, today }) {
  const may = useMayEdit();
  const { busy, call } = useRecords();
  const [mv, setMv] = useState(null),
    [sp, setSp] = useState(null);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Moniepoint (in the books)", kn(balances?.moniepoint)],
          ["Jaiz (in the books)", kn(balances?.jaiz)],
          ["Petty cash (in the books)", kn(balances?.petty)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-card p-4 shadow-sm">
            <p className="text-sm text-muted">{l}</p>
            <p className="text-lg font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Count the petty cash box now and then: it should hold what the books say. Larger spending goes through
          Expenses for approval; petty cash is for small, everyday costs.
        </p>
        {may && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="soft"
              onClick={() => setMv({ from: "transfer", to: "petty", amount: "", date: today, note: "" })}
            >
              Move money
            </Button>
            <Button
              icon="plus"
              size="sm"
              onClick={() =>
                setSp({
                  division: divisions.find((d) => d.value === "prints")?.value || divisions[0]?.value,
                  category: "Transport and delivery",
                  amount: "",
                  date: today,
                  description: "",
                })
              }
            >
              Petty cash spending
            </Button>
          </div>
        )}
      </div>
      <DataTable
        rows={moves}
        empty={<EmptyState icon="coins" title="Nothing recorded yet" />}
        columns={[
          { key: "date", label: "Date", render: (x) => <Day v={x.date} /> },
          {
            key: "what",
            label: "What",
            render: (m) =>
              m.type === "move" ? (
                <span>
                  {place(m.from)} to {place(m.to)}
                  {m.note && <span className="block text-xs text-muted">{m.note}</span>}
                </span>
              ) : (
                <span>
                  {m.description}
                  <span className="block text-xs text-muted">Petty cash · {m.category}</span>
                </span>
              ),
          },
          { key: "amount", label: "Amount", render: (m) => nn(m.amount) },
          { key: "by", label: "By" },
        ]}
      />
      <Drawer
        open={!!mv}
        onClose={() => setMv(null)}
        title="Move money"
        footer={
          mv && (
            <>
              <Button variant="outline" size="sm" onClick={() => setMv(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!num(mv.amount) || mv.from === mv.to}
                onClick={async () => {
                  if (await call("cash.move", { move: { ...mv, amount: num(mv.amount) } }, "Recorded.")) setMv(null);
                }}
              >
                Record
              </Button>
            </>
          )
        }
      >
        {mv && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              For example: cash taken from Moniepoint to top up petty cash, or a profit share moved to Jaiz.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From">
                {(p) => (
                  <Select
                    {...p}
                    value={mv.from}
                    onChange={(v) => setMv({ ...mv, from: v })}
                    options={METHODS}
                    ariaLabel="From"
                  />
                )}
              </Field>
              <Field label="To">
                {(p) => (
                  <Select
                    {...p}
                    value={mv.to}
                    onChange={(v) => setMv({ ...mv, to: v })}
                    options={METHODS}
                    ariaLabel="To"
                  />
                )}
              </Field>
              <Amount label="Amount (₦)" required value={mv.amount} onChange={(v) => setMv({ ...mv, amount: v })} />
              <Field label="Date">
                {(p) => <DatePicker {...p} value={mv.date} onChange={(v) => setMv({ ...mv, date: v })} />}
              </Field>
            </div>
            <Field label="Note">
              {(p) => <TextInput {...p} value={mv.note} onChange={(e) => setMv({ ...mv, note: e.target.value })} />}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!sp}
        onClose={() => setSp(null)}
        title="Petty cash spending"
        footer={
          sp && (
            <>
              <Button variant="outline" size="sm" onClick={() => setSp(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!num(sp.amount) || sp.description.length < 3}
                onClick={async () => {
                  if (await call("cash.petty", { spend: { ...sp, amount: num(sp.amount) } }, "Recorded.")) setSp(null);
                }}
              >
                Record
              </Button>
            </>
          )
        }
      >
        {sp && (
          <div className="space-y-4">
            <Field label="What for" required>
              {(p) => (
                <TextInput
                  {...p}
                  value={sp.description}
                  onChange={(e) => setSp({ ...sp, description: e.target.value })}
                  placeholder="Okada to deliver banners"
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Amount label="Amount (₦)" required value={sp.amount} onChange={(v) => setSp({ ...sp, amount: v })} />
              <Field label="Date">
                {(p) => <DatePicker {...p} value={sp.date} onChange={(v) => setSp({ ...sp, date: v })} />}
              </Field>
              <Field label="Kind of cost">
                {(p) => (
                  <Select
                    {...p}
                    value={sp.category}
                    onChange={(v) => setSp({ ...sp, category: v })}
                    options={CATEGORIES}
                    ariaLabel="Kind of cost"
                  />
                )}
              </Field>
              <Field label="Division">
                {(p) => (
                  <Select
                    {...p}
                    value={sp.division}
                    onChange={(v) => setSp({ ...sp, division: v })}
                    options={divisions}
                    ariaLabel="Division"
                  />
                )}
              </Field>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
