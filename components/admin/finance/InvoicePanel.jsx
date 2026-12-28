"use client";
import Link from "@/components/ui/Link";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { statusTone } from "@/lib/status";
import { naira } from "@/lib/format";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { Badge, Button, EmptyState, Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

const LABEL = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };
const KINDS = [
  { value: "deposit", label: "Deposit (a percentage of the order)" },
  { value: "balance", label: "Balance (what is left to invoice)" },
  { value: "full", label: "Full amount from the quote" },
  { value: "custom", label: "Custom lines" },
];
const num = (v) => Number(String(v).replace(/,/g, "")) || 0;

export default function InvoicePanel({ order, invoices, canCreate, canVoid, canPay, defaults }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [cf, setCf] = useState(null),
    [pf, setPf] = useState(null),
    [nf, setNf] = useState(null);
  const open = (i) => outstandingMinor(i) / 100;
  const create = async () => {
    const body = {
      action: "create",
      orderId: order.id,
      kind: cf.kind,
      dueDate: cf.dueDate || null,
      notes: cf.notes || "",
    };
    if (cf.kind === "deposit") body.percent = num(cf.percent) || undefined;
    if (cf.kind === "custom")
      body.items = cf.items
        .filter((i) => i.description)
        .map((i) => ({ description: i.description, qty: num(i.qty), unitPrice: num(i.unitPrice) }));
    if (await run(() => post("/api/admin/invoices", body), "Invoice issued and sent.")) setCf(null);
  };
  return (
    <div className="space-y-4 rounded-card bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="!text-lg">Invoices</h3>
        {canCreate && (
          <Button
            size="sm"
            icon="plus"
            onClick={() =>
              setCf({
                kind: defaults.depositPercent ? "deposit" : "full",
                percent: defaults.depositPercent ? String(defaults.depositPercent) : "",
                dueDate: "",
                notes: "",
                items: [{ description: "", qty: "1", unitPrice: "" }],
              })
            }
          >
            New invoice
          </Button>
        )}
      </div>
      {invoices.length ? (
        <ul className="space-y-3">
          {invoices.map((i) => (
            <li key={i.id} className="space-y-2 rounded-2xl bg-panel/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/finance/invoices/${i.id}`} className="underline">
                  {i.number}
                </Link>
                <Badge tone={statusTone("invoice", i.status)} dot>
                  {LABEL[i.status]}
                </Badge>
              </div>
              <p className="text-sm text-muted">
                {i.kind} · {naira(i.total)}
                {i.paid ? ` · paid ${naira(i.paid)}` : ""}
                {i.credited ? ` · credited ${naira(i.credited)}` : ""}
                {i.dueDate ? ` · due ${i.dueDate}` : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                {canPay && ["issued", "part_paid"].includes(i.status) && (
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() =>
                      setPf({
                        invoiceId: i.id,
                        number: i.number,
                        amount: String(open(i)),
                        method: "transfer",
                        reference: "",
                      })
                    }
                  >
                    Record payment
                  </Button>
                )}
                {canCreate && ["issued", "part_paid"].includes(i.status) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setNf({ id: i.id, number: i.number, net: "", reason: "" })}
                  >
                    Credit note
                  </Button>
                )}
                {canVoid && i.status === "issued" && !i.paid && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (
                        await dialogs.confirm({
                          title: `Void ${i.number}?`,
                          message: "This reverses the invoice in the books. It cannot be undone.",
                          confirmLabel: "Void invoice",
                          danger: true,
                        })
                      )
                        run(() => post("/api/admin/invoices", { action: "void", id: i.id }), "Invoice voided.");
                    }}
                  >
                    Void
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="receipt" title="No invoices yet">
          Invoice a deposit or the full amount once the order is confirmed.
        </EmptyState>
      )}

      <Drawer
        open={!!cf}
        onClose={() => setCf(null)}
        title="New invoice"
        width="sm:max-w-lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCf(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (
                  await dialogs.confirm({
                    title: "Issue this invoice?",
                    message: "It is posted to the books and emailed to the customer straight away.",
                    confirmLabel: "Issue invoice",
                  })
                )
                  create();
              }}
            >
              Issue invoice
            </Button>
          </>
        }
      >
        {cf && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Order {order.ref} · total {naira(order.total)}
              {defaults.vatRate ? ` · VAT ${defaults.vatRate}% is added` : ""}
            </p>
            <Field label="What to invoice">
              {(p) => (
                <Select
                  {...p}
                  value={cf.kind}
                  onChange={(v) => setCf({ ...cf, kind: v })}
                  options={KINDS}
                  ariaLabel="Invoice type"
                />
              )}
            </Field>
            {cf.kind === "deposit" && (
              <Field label="Deposit percentage">
                {(p) => (
                  <TextInput
                    {...p}
                    inputMode="decimal"
                    value={cf.percent}
                    onChange={(e) => setCf({ ...cf, percent: e.target.value })}
                  />
                )}
              </Field>
            )}
            {cf.kind === "custom" && (
              <div className="space-y-3">
                {cf.items.map((it, n) => (
                  <div key={n} className="grid gap-2 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[1fr_80px_130px_auto]">
                    <TextInput
                      aria-label="Description"
                      placeholder="Description"
                      value={it.description}
                      onChange={(e) =>
                        setCf({
                          ...cf,
                          items: cf.items.map((x, m) => (m === n ? { ...x, description: e.target.value } : x)),
                        })
                      }
                    />
                    <TextInput
                      aria-label="Qty"
                      inputMode="decimal"
                      value={it.qty}
                      onChange={(e) =>
                        setCf({ ...cf, items: cf.items.map((x, m) => (m === n ? { ...x, qty: e.target.value } : x)) })
                      }
                    />
                    <TextInput
                      aria-label="Unit price"
                      inputMode="decimal"
                      placeholder="Unit ₦"
                      value={it.unitPrice}
                      onChange={(e) =>
                        setCf({
                          ...cf,
                          items: cf.items.map((x, m) => (m === n ? { ...x, unitPrice: e.target.value } : x)),
                        })
                      }
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Remove"
                      disabled={cf.items.length === 1}
                      onClick={() => setCf({ ...cf, items: cf.items.filter((_, m) => m !== n) })}
                    >
                      <Icon name="trash" size={16} />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="soft"
                  size="sm"
                  icon="plus"
                  onClick={() => setCf({ ...cf, items: [...cf.items, { description: "", qty: "1", unitPrice: "" }] })}
                >
                  Add a line
                </Button>
              </div>
            )}
            <Field label="Due date" hint="Defaults to 14 days.">
              {(p) => <DatePicker {...p} value={cf.dueDate} onChange={(v) => setCf({ ...cf, dueDate: v })} />}
            </Field>
            <Field label="Notes (shown on the invoice)">
              {(p) => (
                <Textarea {...p} rows={2} value={cf.notes} onChange={(e) => setCf({ ...cf, notes: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!pf}
        onClose={() => setPf(null)}
        title={pf ? `Payment on ${pf.number}` : ""}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPf(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              disabled={!num(pf?.amount)}
              onClick={async () => {
                if (
                  await run(
                    () =>
                      post(`/api/admin/orders/${order.id}`, {
                        action: "payment",
                        invoiceId: pf.invoiceId,
                        amount: num(pf.amount),
                        method: pf.method,
                        reference: pf.reference,
                      }),
                    "Payment recorded."
                  )
                )
                  setPf(null);
              }}
            >
              Record payment
            </Button>
          </>
        }
      >
        {pf && (
          <div className="space-y-4">
            <Field label="Amount (₦)">
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="decimal"
                  value={pf.amount}
                  onChange={(e) => setPf({ ...pf, amount: e.target.value })}
                />
              )}
            </Field>
            <Field label="Paid into">
              {(p) => (
                <Select
                  {...p}
                  value={pf.method}
                  onChange={(v) => setPf({ ...pf, method: v })}
                  ariaLabel="Paid into"
                  options={[
                    { value: "transfer", label: "Moniepoint" },
                    { value: "jaiz", label: "Jaiz" },
                    { value: "pos", label: "Moniepoint, by POS card" },
                    { value: "cash", label: "Cash" },
                  ]}
                />
              )}
            </Field>
            <Field label={pf.method === "cash" ? "Note (optional)" : "Bank reference"} required={pf.method !== "cash"}>
              {(p) => (
                <TextInput {...p} value={pf.reference} onChange={(e) => setPf({ ...pf, reference: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!nf}
        onClose={() => setNf(null)}
        title={nf ? `Credit note for ${nf.number}` : ""}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setNf(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              disabled={!num(nf?.net) || (nf?.reason || "").length < 3}
              onClick={async () => {
                if (
                  await run(
                    () =>
                      post("/api/admin/invoices", { action: "credit", id: nf.id, net: num(nf.net), reason: nf.reason }),
                    "Credit note issued."
                  )
                )
                  setNf(null);
              }}
            >
              Issue credit note
            </Button>
          </>
        }
      >
        {nf && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              A credit note reduces what the customer owes, for example after a correction or a discount.
            </p>
            <Field label="Amount before VAT (₦)">
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="decimal"
                  value={nf.net}
                  onChange={(e) => setNf({ ...nf, net: e.target.value })}
                />
              )}
            </Field>
            <Field label="Reason" required>
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  value={nf.reason}
                  onChange={(e) => setNf({ ...nf, reason: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
    </div>
  );
}
