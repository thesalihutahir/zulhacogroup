"use client";
import { useState } from "react";
import { Button, DataTable, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, DatePicker, Checkbox } from "@/components/ui/forms";
import { useRecords, nn, useMayEdit } from "./parts";

/** The year-end (or any) stock count: what is on the shelf, signed by who counted and who checked. */
export default function CountTab({ stock, counts, today }) {
  const may = useMayEdit();
  const { busy, call } = useRecords();
  const [nw, setNw] = useState(null),
    [view, setView] = useState(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Count everything in stock on 31 December (and any other time you want to check). The law asks for a signed
          year-end count where a company holds goods. Value is at the cost on each stock item.
        </p>
        {may && (
          <Button
            icon="plus"
            size="sm"
            disabled={!stock.length}
            onClick={() =>
              setNw({
                date: today,
                countedBy: "",
                checkedBy: "",
                notes: "",
                adjust: true,
                counted: Object.fromEntries(stock.map((s) => [s.id, String(s.quantity)])),
              })
            }
          >
            Start a count
          </Button>
        )}
      </div>
      {!stock.length && <p className="text-sm text-muted">Add your stock items in Stock first.</p>}
      <DataTable
        rows={counts}
        empty={<EmptyState icon="grid" title="No stock counts yet" />}
        columns={[
          {
            key: "date",
            label: "Date",
            render: (c) => (
              <button type="button" className="underline" onClick={() => setView(c)}>
                {c.date}
              </button>
            ),
          },
          { key: "countedBy", label: "Counted by" },
          { key: "checkedBy", label: "Checked by" },
          { key: "value", label: "Value", render: (c) => nn(c.value) },
          {
            key: "diff",
            label: "Differences",
            render: (c) => String((c.lines || []).filter((l) => l.counted !== l.system).length),
          },
        ]}
      />
      <Drawer
        open={!!nw}
        onClose={() => setNw(null)}
        title="Stock count"
        width="sm:max-w-2xl"
        footer={
          nw && (
            <>
              <Button variant="outline" size="sm" onClick={() => setNw(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={nw.countedBy.length < 2}
                onClick={async () => {
                  const count = {
                    date: nw.date,
                    countedBy: nw.countedBy,
                    checkedBy: nw.checkedBy,
                    notes: nw.notes,
                    adjust: nw.adjust,
                    lines: stock.map((s) => ({ itemId: s.id, counted: Number(nw.counted[s.id] || 0) })),
                  };
                  if (await call("stock.count", { count }, "Count saved.")) setNw(null);
                }}
              >
                Save the count
              </Button>
            </>
          )
        }
      >
        {nw && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Date">
                {(p) => <DatePicker {...p} value={nw.date} onChange={(v) => setNw({ ...nw, date: v })} />}
              </Field>
              <Field label="Counted by" required>
                {(p) => (
                  <TextInput
                    {...p}
                    value={nw.countedBy}
                    onChange={(e) => setNw({ ...nw, countedBy: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Checked by">
                {(p) => (
                  <TextInput
                    {...p}
                    value={nw.checkedBy}
                    onChange={(e) => setNw({ ...nw, checkedBy: e.target.value })}
                  />
                )}
              </Field>
            </div>
            <div className="space-y-2">
              {stock.map((s) => {
                const c = Number(nw.counted[s.id] || 0);
                return (
                  <div
                    key={s.id}
                    className="grid grid-cols-[1fr_7rem] items-center gap-3 rounded-xl bg-panel px-3 py-2"
                  >
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted">
                        Books say {s.quantity} {s.unit}
                        {c !== s.quantity ? ` · difference ${c - s.quantity > 0 ? "+" : ""}${c - s.quantity}` : ""}
                      </p>
                    </div>
                    <TextInput
                      aria-label={`Counted ${s.name}`}
                      inputMode="decimal"
                      value={nw.counted[s.id]}
                      onChange={(e) =>
                        setNw({ ...nw, counted: { ...nw.counted, [s.id]: e.target.value.replace(/[^\d.]/g, "") } })
                      }
                    />
                  </div>
                );
              })}
            </div>
            <Checkbox
              checked={nw.adjust}
              onChange={(v) => setNw({ ...nw, adjust: v })}
              label="Correct the stock levels to what was counted"
            />
            <Field label="Notes">
              {(p) => (
                <Textarea {...p} rows={2} value={nw.notes} onChange={(e) => setNw({ ...nw, notes: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!view}
        onClose={() => setView(null)}
        title={view ? `Stock count, ${view.date}` : ""}
        width="sm:max-w-2xl"
      >
        {view && (
          <div className="space-y-4">
            <p className="text-sm">
              Counted by {view.countedBy}
              {view.checkedBy ? `, checked by ${view.checkedBy}` : ""}. Value {nn(view.value)}.
            </p>
            <DataTable
              rows={(view.lines || []).map((l) => ({ ...l, id: l.itemId }))}
              columns={[
                { key: "name", label: "Item" },
                { key: "system", label: "Books" },
                { key: "counted", label: "Counted" },
                { key: "v", label: "Value", render: (l) => nn(l.counted * l.unitCost) },
              ]}
            />
            {view.notes && <p className="text-sm">{view.notes}</p>}
          </div>
        )}
      </Drawer>
    </div>
  );
}
