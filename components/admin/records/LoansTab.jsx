"use client";
import { plainMoney } from "@/lib/format";
import { useState } from "react";
import { murabahaSchedule } from "@/lib/core/records.js";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { useRecords, Amount, Attach, num, kn, nn, METHODS, ASSET_TYPES, LIFE, Day, useMayEdit } from "./parts";

const KINDS = [
  { value: "murabaha", label: "Murabaha (the bank buys the items and sells them to us)" },
  { value: "qard", label: "Interest-free loan of money (Qard)" },
];

export default function LoansTab({ loans, divisions, today }) {
  const may = useMayEdit();
  const { busy, call } = useRecords();
  const [nw, setNw] = useState(null),
    [ed, setEd] = useState(null),
    [pay, setPay] = useState(null);
  const blank = () => ({
    lender: "",
    kind: "murabaha",
    division: divisions.find((d) => d.value === "prints")?.value || divisions[0]?.value,
    reference: "",
    startedOn: today,
    firstDue: today,
    count: "12",
    profit: "",
    amount: "",
    method: "transfer",
    items: [{ name: "", category: "Printing machine", cost: "", lifeYears: "5", serial: "" }],
    guarantor: "",
    notes: "",
  });
  const cost = nw ? (nw.kind === "murabaha" ? nw.items.reduce((t, i) => t + num(i.cost), 0) : num(nw.amount)) : 0;
  const preview =
    nw && cost > 0 && num(nw.count) > 0
      ? murabahaSchedule({
          cost,
          profit: nw.kind === "murabaha" ? num(nw.profit) : 0,
          count: num(nw.count),
          firstDue: nw.firstDue,
        })
      : null;
  const setItem = (i, patch) => setNw({ ...nw, items: nw.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Each Murabaha or loan: the agreed price, the instalments and what is left. A Murabaha adds its items to the
          asset register and a charge to the Governance registers, and its profit becomes a cost month by month.
        </p>
        {may && (
          <Button icon="plus" size="sm" onClick={() => setNw(blank())}>
            Record financing
          </Button>
        )}
      </div>
      <DataTable
        rows={loans}
        empty={<EmptyState icon="coins" title="No financing recorded" />}
        columns={[
          {
            key: "lender",
            label: "Lender",
            render: (l) => (
              <button type="button" className="text-left underline" onClick={() => setEd(l)}>
                {l.lender}
                <span className="inline-block w-full text-xs text-muted">
                  {l.kind === "murabaha" ? "Murabaha" : "Interest-free loan"}
                  {l.reference ? ` · ${l.reference}` : ""}
                </span>
              </button>
            ),
          },
          { key: "total", label: "Total to pay", render: (l) => kn(l.position.totalKobo) },
          { key: "left", label: "Left", render: (l) => kn(l.position.leftKobo) },
          {
            key: "next",
            label: "Next",
            render: (l) =>
              l.status === "settled" ? (
                <Badge tone="success" dot>
                  Paid off
                </Badge>
              ) : l.position.next ? (
                <span>
                  {kn(l.position.next.owingKobo)} on {l.position.next.due}
                  {l.position.late > 0 && (
                    <span className="ml-2 inline-block">
                      <Badge tone="danger" dot>
                        {l.position.late} late
                      </Badge>
                    </span>
                  )}
                </span>
              ) : (
                ""
              ),
          },
        ]}
      />

      <Drawer
        open={!!nw}
        onClose={() => setNw(null)}
        title="Record financing"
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
                disabled={!nw.lender || !cost}
                onClick={async () => {
                  const ok = await call(
                    "loan.create",
                    {
                      loan: {
                        ...nw,
                        count: num(nw.count),
                        profit: num(nw.profit),
                        amount: num(nw.amount),
                        items:
                          nw.kind === "murabaha"
                            ? nw.items
                                .filter((i) => i.name)
                                .map((i) => ({ ...i, cost: num(i.cost), lifeYears: num(i.lifeYears) }))
                            : [],
                      },
                    },
                    "Recorded."
                  );
                  if (ok) setNw(null);
                }}
              >
                Record
              </Button>
            </>
          )
        }
      >
        {nw && (
          <div className="space-y-4">
            <Field label="Kind">
              {(p) => (
                <Select
                  {...p}
                  value={nw.kind}
                  onChange={(v) => setNw({ ...nw, kind: v })}
                  options={KINDS}
                  ariaLabel="Kind"
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Lender" required>
                {(p) => (
                  <TextInput
                    {...p}
                    value={nw.lender}
                    onChange={(e) => setNw({ ...nw, lender: e.target.value })}
                    placeholder="Quantum Microfinance Bank"
                  />
                )}
              </Field>
              <Field label="Their reference">
                {(p) => (
                  <TextInput
                    {...p}
                    value={nw.reference}
                    onChange={(e) => setNw({ ...nw, reference: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Division">
                {(p) => (
                  <Select
                    {...p}
                    value={nw.division}
                    onChange={(v) => setNw({ ...nw, division: v })}
                    options={divisions}
                    ariaLabel="Division"
                  />
                )}
              </Field>
              <Field label={nw.kind === "murabaha" ? "Date we took the items" : "Date the money came in"} required>
                {(p) => <DatePicker {...p} value={nw.startedOn} onChange={(v) => setNw({ ...nw, startedOn: v })} />}
              </Field>
            </div>
            {nw.kind === "murabaha" ? (
              <div className="space-y-3">
                <p className="field-label !mb-0">What the bank is buying for us (at the price the bank paid)</p>
                {nw.items.map((it, i) => (
                  <div
                    key={i}
                    className="grid gap-2 rounded-2xl bg-panel p-3 sm:grid-cols-[2fr_1.2fr_1fr_0.7fr_auto] sm:items-end"
                  >
                    <TextInput
                      aria-label="Item"
                      placeholder="6 ft flex printer"
                      value={it.name}
                      onChange={(e) => setItem(i, { name: e.target.value })}
                    />
                    <Select
                      value={it.category}
                      onChange={(v) => setItem(i, { category: v, lifeYears: String(LIFE[v] || 3) })}
                      options={ASSET_TYPES}
                      ariaLabel="Type"
                    />
                    <MoneyInput
                      aria-label="Cost"
                      placeholder="Cost ₦"
                      value={it.cost}
                      onChange={(typed) => setItem(i, { cost: typed })}
                    />
                    <TextInput
                      aria-label="Life in years"
                      inputMode="decimal"
                      placeholder="Years"
                      value={it.lifeYears}
                      onChange={(e) => setItem(i, { lifeYears: e.target.value.replace(/[^\d.]/g, "") })}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={nw.items.length === 1}
                      onClick={() => setNw({ ...nw, items: nw.items.filter((_, n) => n !== i) })}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Button
                  variant="soft"
                  size="sm"
                  icon="plus"
                  onClick={() =>
                    setNw({
                      ...nw,
                      items: [
                        ...nw.items,
                        { name: "", category: "Printing machine", cost: "", lifeYears: "5", serial: "" },
                      ],
                    })
                  }
                >
                  Add an item
                </Button>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Amount
                    label="Bank's agreed profit (₦)"
                    value={nw.profit}
                    onChange={(v) => setNw({ ...nw, profit: v })}
                    hint={cost ? `Cost of items: ${nn(cost)}` : ""}
                  />
                  <Field label="Profit as a percentage of cost">
                    {(p) => (
                      <TextInput
                        {...p}
                        inputMode="decimal"
                        placeholder="e.g. 15"
                        value={
                          cost && nw.profit !== "" ? String(Math.round((num(nw.profit) / cost) * 10000) / 100) : ""
                        }
                        onChange={(e) => {
                          const pc = Number(e.target.value.replace(/[^\d.]/g, ""));
                          setNw({ ...nw, profit: cost ? plainMoney(Math.round(cost * pc) / 100) : "" });
                        }}
                      />
                    )}
                  </Field>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Amount
                  label="Amount received (₦)"
                  required
                  value={nw.amount}
                  onChange={(v) => setNw({ ...nw, amount: v })}
                />
                <Field label="Received into">
                  {(p) => (
                    <Select
                      {...p}
                      value={nw.method}
                      onChange={(v) => setNw({ ...nw, method: v })}
                      options={METHODS}
                      ariaLabel="Received into"
                    />
                  )}
                </Field>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Amount
                label="Number of monthly instalments"
                value={nw.count}
                onChange={(v) => setNw({ ...nw, count: v })}
              />
              <Field label="First instalment due">
                {(p) => <DatePicker {...p} value={nw.firstDue} onChange={(v) => setNw({ ...nw, firstDue: v })} />}
              </Field>
            </div>
            {preview && (
              <p className="rounded-2xl bg-panel p-3 text-sm">
                Total to pay {kn(preview.reduce((t, s) => t + s.amountKobo, 0))}: {preview.length} instalments of{" "}
                {kn(preview[0].amountKobo)}, from {preview[0].due} to {preview[preview.length - 1].due}.
              </p>
            )}
            <Field label="Guarantor">
              {(p) => (
                <TextInput {...p} value={nw.guarantor} onChange={(e) => setNw({ ...nw, guarantor: e.target.value })} />
              )}
            </Field>
            <Field label="Notes">
              {(p) => (
                <Textarea {...p} rows={2} value={nw.notes} onChange={(e) => setNw({ ...nw, notes: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!ed}
        onClose={() => setEd(null)}
        title={ed ? `${ed.lender}${ed.reference ? ` · ${ed.reference}` : ""}` : ""}
        width="sm:max-w-2xl"
        footer={
          may &&
          ed &&
          ed.status === "active" && (
            <Button
              size="sm"
              onClick={() =>
                setPay({
                  id: ed.id,
                  amount: ed.position.next ? String(ed.position.next.owingKobo / 100) : "",
                  date: today,
                  method: "transfer",
                  reference: "",
                })
              }
            >
              Record a payment
            </Button>
          )
        }
      >
        {ed && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                ["Cost", nn(ed.cost)],
                ["Bank's profit", nn(ed.profit)],
                ["Paid", kn(ed.position.paidKobo)],
                ["Left", kn(ed.position.leftKobo)],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt className="text-muted">{l}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {ed.items?.length > 0 && <p className="text-sm">Items: {ed.items.map((i) => i.name).join(", ")}</p>}
            {ed.guarantor && <p className="text-sm">Guarantor: {ed.guarantor}</p>}
            <DataTable
              rows={ed.schedule.map((s) => ({ ...s, id: s.n }))}
              columns={[
                { key: "n", label: "No." },
                { key: "due", label: "Due", render: (x) => <Day v={x.due} /> },
                { key: "amount", label: "Instalment", render: (s) => kn(s.amountKobo) },
                {
                  key: "state",
                  label: "",
                  render: (s) => {
                    const before = ed.schedule.filter((x) => x.n < s.n).reduce((t, x) => t + x.amountKobo, 0),
                      covered = ed.position.paidKobo - before;
                    return covered >= s.amountKobo ? (
                      <Badge tone="success" dot>
                        Paid
                      </Badge>
                    ) : s.due < today ? (
                      <Badge tone="danger" dot>
                        {covered > 0 ? "Part paid, late" : "Late"}
                      </Badge>
                    ) : covered > 0 ? (
                      <Badge tone="warning" dot>
                        Part paid
                      </Badge>
                    ) : (
                      ""
                    );
                  },
                },
              ]}
            />
            {(ed.payments || []).length > 0 && (
              <div className="space-y-1 text-sm">
                <p className="field-label !mb-0">Payments</p>
                {ed.payments.map((p) => (
                  <p key={p.n}>
                    {p.date}: {nn(p.amount)}
                    {p.reference ? ` · ${p.reference}` : ""} · {p.by}
                  </p>
                ))}
              </div>
            )}
            <Attach scope="loan" id={ed.id} files={ed.files} />
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!pay}
        onClose={() => setPay(null)}
        title="Record a payment"
        footer={
          pay && (
            <>
              <Button variant="outline" size="sm" onClick={() => setPay(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!num(pay.amount)}
                onClick={async () => {
                  if (
                    await call("loan.pay", { id: pay.id, payment: { ...pay, amount: num(pay.amount), id: undefined } })
                  ) {
                    setPay(null);
                    setEd(null);
                  }
                }}
              >
                Record
              </Button>
            </>
          )
        }
      >
        {pay && (
          <div className="space-y-4">
            <Amount
              label="Amount paid (₦)"
              required
              value={pay.amount}
              onChange={(v) => setPay({ ...pay, amount: v })}
            />
            <Field label="Paid on">
              {(p) => <DatePicker {...p} value={pay.date} onChange={(v) => setPay({ ...pay, date: v })} />}
            </Field>
            <Field label="Paid from">
              {(p) => (
                <Select
                  {...p}
                  value={pay.method}
                  onChange={(v) => setPay({ ...pay, method: v })}
                  options={METHODS}
                  ariaLabel="Paid from"
                />
              )}
            </Field>
            <Field label="Reference">
              {(p) => (
                <TextInput
                  {...p}
                  value={pay.reference}
                  onChange={(e) => setPay({ ...pay, reference: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
    </div>
  );
}
