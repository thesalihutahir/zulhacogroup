"use client";
import { useState } from "react";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select, DatePicker } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useRecords, Amount, Attach, num, nn, METHODS, CATEGORIES, Day, useMayEdit } from "./parts";

const tone = (b, today) =>
  b.status === "paid"
    ? ["success", "Paid"]
    : b.status === "void"
      ? ["neutral", "Cancelled"]
      : b.dueDate && b.dueDate < today
        ? ["danger", "Overdue"]
        : b.status === "part"
          ? ["warning", "Part paid"]
          : ["neutral", "Unpaid"];

export default function BillsTab({ bills, suppliers, divisions, today }) {
  const may = useMayEdit();
  const { busy, call } = useRecords(),
    dialogs = useDialogs();
  const [nw, setNw] = useState(null),
    [ed, setEd] = useState(null),
    [pay, setPay] = useState(null),
    [show, setShow] = useState("open");
  const open = bills.filter((b) => b.status === "unpaid" || b.status === "part");
  const owed = open.reduce((t, b) => t + (Number(b.amount) - Number(b.paid || 0)), 0),
    overdue = open
      .filter((b) => b.dueDate && b.dueDate < today)
      .reduce((t, b) => t + (Number(b.amount) - Number(b.paid || 0)), 0);
  const rows = show === "open" ? open : bills;
  const supOpts = [
    ...suppliers.map((s) => ({ value: s.id, label: s.name })),
    { value: "", label: "Someone else (type the name)" },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ["We owe suppliers", nn(owed)],
          ["Of which overdue", nn(overdue)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-card p-4 shadow-sm">
            <p className="text-sm text-muted">{l}</p>
            <p className="text-lg font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            ["open", "Not paid"],
            ["all", "All bills"],
          ].map(([v, l]) => (
            <Button key={v} size="sm" variant={show === v ? "primary" : "soft"} onClick={() => setShow(v)}>
              {l}
            </Button>
          ))}
        </div>
        {may && (
          <Button
            icon="plus"
            size="sm"
            onClick={() =>
              setNw({
                supplierId: suppliers[0]?.id || "",
                supplierName: suppliers[0]?.name || "",
                division: divisions.find((d) => d.value === "prints")?.value || divisions[0]?.value,
                category: "Materials and supplies",
                description: "",
                amount: "",
                billDate: today,
                dueDate: "",
                reference: "",
              })
            }
          >
            Record a bill
          </Button>
        )}
      </div>
      <p className="max-w-xl text-sm text-muted">
        A bill is recorded when the supplier or outside printer does the work, even if you pay later, so what the
        company owes is always visible.
      </p>
      <DataTable
        rows={rows}
        empty={<EmptyState icon="receipt" title={show === "open" ? "Nothing owed to suppliers" : "No bills yet"} />}
        columns={[
          {
            key: "supplierName",
            label: "Supplier",
            render: (b) => (
              <button type="button" className="text-left underline" onClick={() => setEd(b)}>
                {b.supplierName}
                <span className="inline-block w-full text-xs text-muted">{b.description}</span>
              </button>
            ),
          },
          { key: "billDate", label: "Date", render: (x) => <Day v={x.billDate} /> },
          { key: "amount", label: "Amount", render: (b) => nn(b.amount) },
          {
            key: "owe",
            label: "Still owed",
            render: (b) => (b.status === "void" ? "" : nn(Number(b.amount) - Number(b.paid || 0))),
          },
          {
            key: "st",
            label: "",
            render: (b) => {
              const [t, l] = tone(b, today);
              return (
                <Badge tone={t} dot>
                  {l}
                  {b.dueDate && b.status !== "paid" && b.status !== "void" ? ` · due ${b.dueDate}` : ""}
                </Badge>
              );
            },
          },
        ]}
      />

      <Drawer
        open={!!nw}
        onClose={() => setNw(null)}
        title="Record a supplier bill"
        footer={
          nw && (
            <>
              <Button variant="outline" size="sm" onClick={() => setNw(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!nw.supplierName || !nw.description || !num(nw.amount)}
                onClick={async () => {
                  if (
                    await call(
                      "bill.create",
                      { bill: { ...nw, supplierId: nw.supplierId || null, amount: num(nw.amount) } },
                      "Bill recorded."
                    )
                  )
                    setNw(null);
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
            <Field label="Supplier">
              {(p) => (
                <Select
                  {...p}
                  value={nw.supplierId}
                  onChange={(v) =>
                    setNw({ ...nw, supplierId: v, supplierName: suppliers.find((s) => s.id === v)?.name || "" })
                  }
                  options={supOpts}
                  ariaLabel="Supplier"
                />
              )}
            </Field>
            {!nw.supplierId && (
              <Field label="Supplier name" required>
                {(p) => (
                  <TextInput
                    {...p}
                    value={nw.supplierName}
                    onChange={(e) => setNw({ ...nw, supplierName: e.target.value })}
                  />
                )}
              </Field>
            )}
            <Field label="What for" required>
              {(p) => (
                <TextInput
                  {...p}
                  value={nw.description}
                  onChange={(e) => setNw({ ...nw, description: e.target.value })}
                  placeholder="Printing 100 jotters for ZG-PR-0012"
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Amount label="Amount (₦)" required value={nw.amount} onChange={(v) => setNw({ ...nw, amount: v })} />
              <Field label="Kind of cost">
                {(p) => (
                  <Select
                    {...p}
                    value={nw.category}
                    onChange={(v) => setNw({ ...nw, category: v })}
                    options={CATEGORIES}
                    ariaLabel="Kind of cost"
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
              <Field label="Their invoice number">
                {(p) => (
                  <TextInput
                    {...p}
                    value={nw.reference}
                    onChange={(e) => setNw({ ...nw, reference: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Bill date" required>
                {(p) => <DatePicker {...p} value={nw.billDate} onChange={(v) => setNw({ ...nw, billDate: v })} />}
              </Field>
              <Field label="Pay by">
                {(p) => <DatePicker {...p} value={nw.dueDate} onChange={(v) => setNw({ ...nw, dueDate: v })} />}
              </Field>
            </div>
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!ed}
        onClose={() => setEd(null)}
        title={ed ? `${ed.supplierName}: ${nn(ed.amount)}` : ""}
        footer={
          may &&
          ed &&
          ed.status !== "paid" &&
          ed.status !== "void" && (
            <>
              {!ed.paid && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    const reason = await dialogs.prompt({
                      title: "Why is this bill cancelled?",
                      confirmLabel: "Cancel the bill",
                      cancelLabel: "Keep it",
                      danger: true,
                    });
                    if (
                      reason !== null &&
                      reason !== undefined &&
                      (await call("bill.void", { id: ed.id, reason }, "Bill cancelled."))
                    )
                      setEd(null);
                  }}
                >
                  Cancel the bill
                </Button>
              )}
              <Button
                size="sm"
                onClick={() =>
                  setPay({
                    id: ed.id,
                    amount: String(Number(ed.amount) - Number(ed.paid || 0)),
                    date: today,
                    method: "transfer",
                    reference: "",
                  })
                }
              >
                Record a payment
              </Button>
            </>
          )
        }
      >
        {ed && (
          <div className="space-y-4">
            <p className="text-sm">
              {ed.description}
              <span className="block text-muted">
                {ed.category} · {divisions.find((d) => d.value === ed.division)?.label || ed.division} · {ed.billDate}
                {ed.reference ? ` · ${ed.reference}` : ""}
              </span>
            </p>
            {(ed.payments || []).map((p) => (
              <p key={p.n} className="text-sm">
                Paid {nn(p.amount)} on {p.date}
                {p.reference ? ` · ${p.reference}` : ""} · {p.by}
              </p>
            ))}
            <Attach scope="bill" id={ed.id} files={ed.files} />
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!pay}
        onClose={() => setPay(null)}
        title="Pay a bill"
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
                  const { id, ...payment } = pay;
                  if (
                    await call(
                      "bill.pay",
                      { id, payment: { ...payment, amount: num(pay.amount) } },
                      "Payment recorded."
                    )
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
