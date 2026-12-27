"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

const money = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const TONE = {
  success: "success",
  pending: "info",
  failed: "danger",
  abandoned: "neutral",
  amount_mismatch: "danger",
  needs_review: "warning",
  resolved: "neutral",
  processed: "success",
  reversed: "danger",
  awaiting_approval: "warning",
  sending: "warning",
  unconfirmed: "warning",
  declined: "neutral",
};
const LABEL = {
  success: "Paid",
  pending: "Waiting",
  failed: "Failed",
  abandoned: "Abandoned",
  amount_mismatch: "Wrong amount",
  needs_review: "Needs a person",
  resolved: "Resolved",
  processed: "Refunded",
  reversed: "Reversed",
  awaiting_approval: "Needs approval",
  sending: "No answer yet",
  unconfirmed: "No answer yet",
  declined: "Declined",
};
const tag = (s) => (
  <Badge tone={TONE[s] || "neutral"} dot>
    {LABEL[s] || s}
  </Badge>
);

export default function PaymentsDesk({
  attempts,
  refunds,
  disputes,
  settlements,
  refundable,
  issues = [],
  canResolve,
}) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const review = attempts.filter((a) => ["needs_review", "amount_mismatch"].includes(a.status));
  const people = review.length + issues.length,
    toApprove = refunds.filter((r) => r.canApprove).length;
  const [tab, setTab] = useState(people ? "review" : toApprove ? "refunds" : "attempts"),
    [rf, setRf] = useState(null),
    [res, setRes] = useState(null),
    [iss, setIss] = useState(null);
  const send = (b) => run(() => post("/api/admin/payments", b));
  const tabs = [
    { id: "attempts", label: "Payments" },
    ...(people ? [{ id: "review", label: `Needs a person (${people})` }] : []),
    ...(refundable.length || refunds.length
      ? [{ id: "refunds", label: `Refunds${toApprove ? ` (${toApprove})` : ""}` }]
      : []),
    { id: "disputes", label: `Disputes${disputes.length ? ` (${disputes.length})` : ""}` },
    ...(settlements ? [{ id: "settlements", label: "Settlements" }] : []),
  ];
  const cols = [
    { key: "when", label: "When" },
    { key: "number", label: "For", render: (a) => a.number || a.reference },
    { key: "method", label: "Method" },
    { key: "amount", label: "Amount", render: (a) => <span className="num">{money(a.amount)}</span> },
    {
      key: "fees",
      label: "Fee",
      render: (a) => (a.fees ? <span className="num text-muted">{money(a.fees)}</span> : ""),
    },
    { key: "status", label: "Status", render: (a) => tag(a.status) },
    {
      key: "x",
      label: "",
      render: (a) =>
        a.status === "pending" ? (
          <Button
            size="sm"
            variant="soft"
            disabled={busy}
            onClick={() => run(() => post("/api/admin/payments", { action: "check", reference: a.reference }))}
          >
            Check now
          </Button>
        ) : a.status === "needs_review" && canResolve ? (
          <Button size="sm" variant="soft" onClick={() => setRes(a)}>
            Resolve
          </Button>
        ) : null,
    },
  ];
  return (
    <div className="space-y-5">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "attempts" && (
        <DataTable
          columns={cols}
          rows={attempts}
          rowKey="reference"
          empty={
            <EmptyState icon="card" title="No online payments yet">
              Payments customers make on the website appear here.
            </EmptyState>
          }
        />
      )}
      {tab === "review" && (
        <>
          {issues.length > 0 && (
            <section className="space-y-3">
              <h2 className="!text-lg">Missing from the books</h2>
              <DataTable
                columns={[
                  { key: "when", label: "When" },
                  { key: "title", label: "What" },
                  { key: "detail", label: "Why" },
                  {
                    key: "x",
                    label: "",
                    render: (i) => (
                      <span className="flex flex-wrap justify-end gap-2">
                        {i.canRetry && (
                          <Button size="sm" disabled={busy} onClick={() => send({ action: "issue.retry", id: i.id })}>
                            Post it now
                          </Button>
                        )}
                        {i.canClose && (
                          <Button size="sm" variant="outline" onClick={() => setIss({ ...i, note: "" })}>
                            Close with a note
                          </Button>
                        )}
                      </span>
                    ),
                  },
                ]}
                rows={issues}
              />
            </section>
          )}
          {review.length > 0 && (
            <>
              <p className="text-sm text-muted">
                The money reached Paystack but could not be applied automatically (for example, the invoice was paid
                another way first, or the amount differed). Decide what happens, then record your decision.
              </p>
              <DataTable
                columns={[...cols.slice(0, 4), { key: "error", label: "Why" }, cols[6]]}
                rows={review}
                rowKey="reference"
              />
            </>
          )}
        </>
      )}
      {tab === "refunds" && (
        <>
          {refundable.length > 0 && (
            <DataTable
              columns={[
                { key: "when", label: "Paid" },
                { key: "ref", label: "Order" },
                { key: "amount", label: "Amount", render: (p) => <span className="num">{money(p.amount)}</span> },
                {
                  key: "x",
                  label: "",
                  render: (p) => (
                    <Button size="sm" variant="soft" onClick={() => setRf({ ...p, value: "", reason: "" })}>
                      Refund
                    </Button>
                  ),
                },
              ]}
              rows={refundable}
            />
          )}
          {refunds.length > 0 && (
            <>
              <h2 className="!text-lg">Refunds asked for</h2>
              <DataTable
                columns={[
                  { key: "when", label: "When" },
                  { key: "reference", label: "Payment" },
                  { key: "amount", label: "Amount", render: (r) => money(r.amount) },
                  { key: "reason", label: "Reason" },
                  { key: "by", label: "Asked by" },
                  { key: "approvedBy", label: "Approved by" },
                  { key: "creditNote", label: "Credit note" },
                  {
                    key: "status",
                    label: "Status",
                    render: (r) => (
                      <>
                        {tag(r.status)}
                        {r.error && <span className="mt-1 block text-sm text-muted">{r.error}</span>}
                      </>
                    ),
                  },
                  {
                    key: "x",
                    label: "",
                    render: (r) => (
                      <span className="flex flex-wrap justify-end gap-2">
                        {r.canApprove && (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={async () => {
                              if (
                                await dialogs.confirm({
                                  title: `Refund ${money(r.amount)}?`,
                                  message: `${r.by} asked for this: ${r.reason}. The money goes back to the customer through Paystack.`,
                                  confirmLabel: "Approve refund",
                                })
                              )
                                send({ action: "refund.approve", id: r.id });
                            }}
                          >
                            Approve
                          </Button>
                        )}
                        {(r.canApprove || r.canWithdraw) && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => send({ action: "refund.decline", id: r.id })}
                          >
                            {r.canWithdraw ? "Withdraw" : "Decline"}
                          </Button>
                        )}
                        {r.canCheck && (
                          <Button
                            size="sm"
                            variant="soft"
                            disabled={busy}
                            onClick={() => send({ action: "refund.check", id: r.id })}
                          >
                            Check
                          </Button>
                        )}
                      </span>
                    ),
                  },
                ]}
                rows={refunds}
              />
            </>
          )}
        </>
      )}
      {tab === "disputes" &&
        (disputes.length ? (
          <DataTable
            columns={[
              { key: "reference", label: "Payment" },
              { key: "amount", label: "Amount", render: (d) => (d.amount ? money(d.amount) : "") },
              { key: "status", label: "Status" },
              { key: "dueAt", label: "Respond by" },
            ]}
            rows={disputes}
          />
        ) : (
          <EmptyState icon="shield" title="No disputes">
            If a customer disputes a card payment, it appears here and the people who handle refunds are alerted.
            Respond in the Paystack dashboard before the deadline.
          </EmptyState>
        ))}
      {tab === "settlements" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-sm text-muted">
              Paystack pays your balance into the bank, minus its fees. Check each one against the bank statement, then
              confirm it to move the money from Paystack clearing to Bank in the books.
            </p>
            <Button
              size="sm"
              loading={busy}
              onClick={() => run(() => post("/api/admin/payments", { action: "settlements" }))}
            >
              Fetch from Paystack
            </Button>
          </div>
          <DataTable
            columns={[
              { key: "date", label: "Date" },
              { key: "gross", label: "Payments", render: (s) => money(s.gross) },
              { key: "fees", label: "Fees", render: (s) => money(s.fees) },
              {
                key: "amount",
                label: "Paid to bank",
                render: (s) => <span className="num font-semibold">{money(s.amount)}</span>,
              },
              { key: "status", label: "Status", render: (s) => tag(s.status) },
              {
                key: "x",
                label: "",
                render: (s) =>
                  s.confirmed ? (
                    <Badge tone="success">In the books</Badge>
                  ) : s.status === "success" ? (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => run(() => post("/api/admin/payments", { action: "confirmSettlement", id: s.id }))}
                    >
                      Confirm
                    </Button>
                  ) : null,
              },
            ]}
            rows={settlements}
            empty={
              <EmptyState icon="bank" title="No settlements fetched yet">
                Use “Fetch from Paystack”.
              </EmptyState>
            }
          />
        </>
      )}
      <Drawer
        open={!!rf}
        onClose={() => setRf(null)}
        title="Refund a payment"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRf(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (
                  await run(() =>
                    post("/api/admin/payments", {
                      action: "refund",
                      paymentId: rf.id,
                      amount: rf.value ? Number(String(rf.value).replace(/,/g, "")) : undefined,
                      reason: rf.reason,
                    })
                  )
                )
                  setRf(null);
              }}
            >
              Ask for refund
            </Button>
          </>
        }
      >
        {rf && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Order {rf.ref}: {money(rf.amount)} paid online. The refund goes back to the customer's card or account
              through Paystack once another director approves it. A credit note is created when it completes.
            </p>
            <Field label="Amount (leave empty for the full amount)">
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="decimal"
                  value={rf.value}
                  onChange={(e) => setRf({ ...rf, value: e.target.value })}
                />
              )}
            </Field>
            <Field label="Reason" required>
              {(p) => (
                <Textarea
                  {...p}
                  rows={3}
                  value={rf.reason}
                  onChange={(e) => setRf({ ...rf, reason: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!iss}
        onClose={() => setIss(null)}
        title="Close this problem"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIss(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              disabled={(iss?.note || "").trim().length < 3}
              onClick={async () => {
                if (await send({ action: "issue.close", id: iss.id, note: iss.note })) setIss(null);
              }}
            >
              Save and close
            </Button>
          </>
        }
      >
        {iss && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              {iss.title}. {iss.detail}
            </p>
            <Field label="How it was dealt with" required>
              {(p) => (
                <Textarea {...p} rows={3} value={iss.note} onChange={(e) => setIss({ ...iss, note: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!res}
        onClose={() => setRes(null)}
        title="Resolve payment"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRes(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (
                  await run(() =>
                    post("/api/admin/payments", { action: "resolve", reference: res.reference, note: res.note || "" })
                  )
                )
                  setRes(null);
              }}
            >
              Save decision
            </Button>
          </>
        }
      >
        {res && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              {money(res.amount)} for {res.number}. {res.error}
            </p>
            <p className="text-sm text-muted">
              Usually: record the payment on the order (or as a deposit), or refund it. Then write what you did here.
            </p>
            <Field label="What was done" required>
              {(p) => (
                <Textarea
                  {...p}
                  rows={3}
                  value={res.note || ""}
                  onChange={(e) => setRes({ ...res, note: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
    </div>
  );
}
