"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { Badge, Button, DataTable, Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";
import { RUN_LABEL } from "./PayrollHome";

const RTONE = {
  draft: "neutral",
  pending_approval: "warning",
  approved: "info",
  paying: "primary",
  paid: "success",
  cancelled: "danger",
};
const LTONE = {
  pending: "neutral",
  sending: "warning",
  queued: "primary",
  paid: "success",
  failed: "danger",
  skipped: "neutral",
};
const LLABEL = {
  pending: "To pay",
  sending: "No answer yet",
  queued: "With Paystack",
  paid: "Paid",
  failed: "Failed",
  skipped: "Nothing to pay",
};
const k = (m) => m / 100,
  num = (v) => Number(String(v).replace(/,/g, "")) || 0;

export default function RunView({ run, canPrepare, canApprove, canDisburse, required, paystack, meUid }) {
  const { busy, run: act } = useAct(),
    dialogs = useDialogs();
  const [open, setOpen] = useState(null),
    [adj, setAdj] = useState([]);
  const call = (b, m) => act(() => post("/api/admin/payroll", { id: run.id, ...b }), m);
  const draft = run.status === "draft",
    mine = run.createdByUid === meUid,
    approved = (run.approvals || []).some((a) => a.uid === meUid);
  const openLine = (l) => {
    setOpen(l);
    setAdj((l.adjustments || []).map((a) => ({ ...a, amount: String(a.amount) })));
  };
  const count = (...st) => run.lines.filter((l) => st.includes(l.payStatus) && l.calc.net > 0).length,
    toPay = count("pending", "failed"),
    withPaystack = count("sending", "queued");
  const cur = open && run.lines.find((l) => l.uid === open.uid);
  const dueNow = run.lines
    .filter((l) => ["pending", "failed"].includes(l.payStatus))
    .reduce((s, l) => s + Math.max(0, l.calc.net), 0);
  const payNow = async () => {
    if (
      await dialogs.confirm({
        title: `Pay ${naira(k(dueNow))} through Paystack?`,
        message:
          "Only people not yet paid are paid, to their saved bank account. Check the totals first. This cannot be undone.",
        confirmLabel: "Send payments",
      })
    )
      call({ action: "run.disburse", method: "paystack" });
  };
  const manual = async () => {
    const ref = await dialogs.prompt({
      title: "Mark everyone as paid?",
      message: "Use this after you have paid with the bank file or another method.",
      label: "Reference (optional)",
      confirmLabel: "Mark as paid",
    });
    if (ref !== null) call({ action: "run.disburse", method: "manual", reference: ref });
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={RTONE[run.status]} dot>
          {RUN_LABEL[run.status]}
        </Badge>
        <span className="text-sm text-muted">
          Prepared by {run.createdBy}
          {run.status === "pending_approval" ? ` · approvals ${(run.approvals || []).length} of ${required}` : ""}
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Gross pay", run.totals.gross],
          ["Deductions", run.totals.deductions],
          ["Net pay", run.totals.net],
          ["Employer cost on top", run.totals.employer],
        ].map(([l, v]) => (
          <div key={l} className="rounded-card bg-card p-5 shadow-sm">
            <p className="text-sm text-muted">{l}</p>
            <p className="text-2xl">{naira(k(v))}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        {draft && canPrepare && (
          <>
            <Button
              disabled={busy}
              onClick={async () => {
                if (
                  await dialogs.confirm({
                    title: "Submit for approval?",
                    message: "You will not be able to change the figures after this.",
                    confirmLabel: "Submit",
                  })
                )
                  call({ action: "run.submit" }, "Submitted for approval.");
              }}
            >
              Submit for approval
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => call({ action: "run.cancel" }, "Run cancelled.")}>
              Cancel run
            </Button>
          </>
        )}
        {run.status === "pending_approval" && canApprove && (
          <>
            <Button icon="check" disabled={busy || mine || approved} onClick={() => call({ action: "run.approve" })}>
              Approve
            </Button>
            {(mine || approved) && (
              <span className="self-center text-sm text-muted">
                {mine ? "You prepared this run, so another person must approve it." : "You have already approved."}
              </span>
            )}
          </>
        )}
        {run.status === "pending_approval" && canPrepare && (
          <Button variant="outline" disabled={busy} onClick={() => call({ action: "run.cancel" }, "Run cancelled.")}>
            Cancel run
          </Button>
        )}
        {["approved", "paying"].includes(run.status) && canDisburse && (
          <>
            {paystack && toPay > 0 && (
              <Button icon="wallet" disabled={busy} onClick={payNow}>
                {run.status === "paying" ? "Retry failed payments" : "Pay with Paystack"}
              </Button>
            )}
            {paystack && withPaystack > 0 && (
              <Button variant="soft" disabled={busy} onClick={() => call({ action: "run.check" })}>
                Check with Paystack
              </Button>
            )}
            {toPay > 0 && (
              <Button variant="outline" disabled={busy} onClick={manual}>
                Mark all as paid
              </Button>
            )}
          </>
        )}
        {["approved", "paying", "paid"].includes(run.status) && (canDisburse || canApprove) && (
          <Button variant="outline" icon="download" href={`/api/admin/payroll/${run.id}/csv`}>
            Bank file (CSV)
          </Button>
        )}
      </div>
      {["approved", "paying"].includes(run.status) && !paystack && (
        <p className="rounded-2xl bg-info-bg p-3 text-sm text-info-fg">
          Sending money from here is off until the Paystack transfer key is added. Use the bank file, then mark the run
          as paid.
        </p>
      )}
      <DataTable
        rows={run.lines}
        rowKey="uid"
        columns={[
          {
            key: "name",
            label: "Staff",
            render: (l) => (
              <button type="button" className="text-left underline" onClick={() => openLine(l)}>
                {l.name}
              </button>
            ),
          },
          { key: "division", label: "Charged to" },
          { key: "gross", label: "Gross", render: (l) => naira(k(l.calc.gross)) },
          { key: "ded", label: "Deductions", render: (l) => naira(k(l.calc.totalDeductions)) },
          { key: "net", label: "Net", render: (l) => naira(k(l.calc.net)) },
          {
            key: "bank",
            label: "Bank",
            render: (l) =>
              l.bank?.accountNumber ? (
                `${l.bank.bankName || "Bank"} ••••${l.bank.accountNumber.slice(-4)}`
              ) : (
                <span className="text-danger-fg">Missing</span>
              ),
          },
          {
            key: "pay",
            label: "Payment",
            render: (l) => (
              <Badge tone={LTONE[l.payStatus]} dot>
                {LLABEL[l.payStatus]}
              </Badge>
            ),
          },
        ]}
      />
      <Drawer open={!!cur} onClose={() => setOpen(null)} title={cur?.name || ""} width="sm:max-w-lg">
        {cur && (
          <div className="space-y-5">
            <dl className="divide-y divide-line rounded-2xl bg-panel/50 px-4 text-sm">
              {[
                ["Basic pay", cur.calc.basic],
                ...(cur.allowances || []).map((a) => [a.label, a.amount * 100]),
                ...(cur.adjustments || [])
                  .filter((a) => a.kind === "earning")
                  .map((a) => [`${a.label} (extra)`, a.amount * 100]),
              ].map(([l, v], i) => (
                <div key={i} className="flex justify-between gap-3 py-2.5">
                  <dt>{l}</dt>
                  <dd>{naira(k(v))}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 py-2.5">
                <dt>Gross pay</dt>
                <dd>{naira(k(cur.calc.gross))}</dd>
              </div>
            </dl>
            <dl className="divide-y divide-line rounded-2xl bg-panel/50 px-4 text-sm">
              {cur.calc.deductions.length ? (
                cur.calc.deductions.map((d, i) => (
                  <div key={i} className="flex justify-between gap-3 py-2.5">
                    <dt>{d.label}</dt>
                    <dd>−{naira(k(d.amount))}</dd>
                  </div>
                ))
              ) : (
                <p className="py-2.5 text-muted">No deductions.</p>
              )}
              <div className="flex justify-between gap-3 py-2.5">
                <dt>Net pay</dt>
                <dd className="text-lg">{naira(k(cur.calc.net))}</dd>
              </div>
            </dl>
            {cur.calc.employer.length > 0 && (
              <p className="text-sm text-muted">
                Paid by the company on top:{" "}
                {cur.calc.employer.map((e) => `${e.label} ${naira(k(e.amount))}`).join(", ")}
              </p>
            )}
            {cur.error && <p className="rounded-xl bg-danger-bg p-3 text-sm text-danger-fg">{cur.error}</p>}
            {draft && canPrepare && (
              <div className="space-y-3">
                <p className="field-label !mb-0">One-off adjustments this month</p>
                {adj.map((a, i) => (
                  <div key={i} className="grid gap-2 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[1fr_110px_130px_auto]">
                    <TextInput
                      aria-label="Label"
                      placeholder="e.g. Bonus"
                      value={a.label}
                      onChange={(e) => setAdj(adj.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))}
                    />
                    <TextInput
                      aria-label="Amount"
                      inputMode="decimal"
                      placeholder="₦"
                      value={a.amount}
                      onChange={(e) => setAdj(adj.map((x, n) => (n === i ? { ...x, amount: e.target.value } : x)))}
                    />
                    <Select
                      value={a.kind === "deduction" ? (a.type === "advance" ? "advance" : "deduction") : "earning"}
                      onChange={(v) =>
                        setAdj(
                          adj.map((x, n) =>
                            n === i
                              ? {
                                  ...x,
                                  kind: v === "earning" ? "earning" : "deduction",
                                  type: v === "advance" ? "advance" : "other",
                                }
                              : x
                          )
                        )
                      }
                      ariaLabel="Kind"
                      options={[
                        { value: "earning", label: "Extra pay" },
                        { value: "deduction", label: "Deduction" },
                        { value: "advance", label: "Loan repayment" },
                      ]}
                    />
                    <Button variant="ghost" size="sm" onClick={() => setAdj(adj.filter((_, n) => n !== i))}>
                      <Icon name="trash" size={16} />
                    </Button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="soft"
                    size="sm"
                    icon="plus"
                    onClick={() => setAdj([...adj, { label: "", amount: "", kind: "earning" }])}
                  >
                    Add
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await call(
                          {
                            action: "run.adjust",
                            uid: cur.uid,
                            adjustments: adj
                              .filter((a) => a.label && num(a.amount) > 0)
                              .map((a) => ({
                                label: a.label,
                                amount: num(a.amount),
                                kind: a.kind,
                                ...(a.kind === "deduction" ? { type: a.type === "advance" ? "advance" : "other" } : {}),
                              })),
                          },
                          "Adjustments saved."
                        )
                      )
                        setOpen(null);
                    }}
                  >
                    Save adjustments
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || run.lines.length < 2}
                    onClick={async () => {
                      if (
                        await dialogs.confirm({
                          title: `Remove ${cur.name} from this run?`,
                          confirmLabel: "Remove",
                          danger: true,
                        })
                      ) {
                        if (await call({ action: "run.remove", uid: cur.uid }, "Removed from the run.")) setOpen(null);
                      }
                    }}
                  >
                    Remove from run
                  </Button>
                </div>
              </div>
            )}
            {["approved", "paying"].includes(run.status) &&
              canDisburse &&
              ["pending", "failed"].includes(cur.payStatus) &&
              cur.calc.net > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    const r = await dialogs.prompt({
                      title: `Mark ${cur.name} as paid?`,
                      label: "Reference (optional)",
                      confirmLabel: "Mark as paid",
                    });
                    if (
                      r !== null &&
                      (await call({ action: "run.markPaid", uid: cur.uid, reference: r }, "Marked as paid."))
                    )
                      setOpen(null);
                  }}
                >
                  Mark as paid manually
                </Button>
              )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
