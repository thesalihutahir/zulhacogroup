"use client";
import { PaperMenu } from "@/components/docs/PaperButtons";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { naira, plainMoney } from "@/lib/format";
import { play } from "@/lib/sound";
import { Badge, Button, Icon } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Head, Item, Items, Money } from "@/components/ui/rows";
import { Drawer } from "@/components/ui/overlay";
import { TextInput, Select } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import Approver from "@/components/admin/money/Approver";
import CodeBox from "@/components/admin/money/CodeBox";
import { useAct } from "../useAct";

const k = (m) => m / 100,
  num = (v) => Number(String(v).replace(/,/g, "")) || 0;
const STATE = {
  draft: ["Not sent for approval yet", "neutral"],
  pending_approval: ["Waiting for approval", "warning"],
  approved: ["Approved, not paid yet", "info"],
  paying: ["Being paid", "warning"],
  paid: ["Paid", "success"],
  cancelled: ["Cancelled", "neutral"],
};

/** One month's pay (approved 27 Dec 2026): who gets what, a second person's yes with their code, then Paystack pays each once. */
export default function RunView(v) {
  const { run, hero, rows, approvers, canPrepare, canApprove, canDisburse, required, paystack, meUid } = v;
  const { busy, run: act, router } = useAct(),
    dialogs = useDialogs(),
    toast = useToast();
  const [open, setOpen] = useState(null),
    [adj, setAdj] = useState([]),
    [asking, setAsking] = useState(""), // "approve" | "pay"
    [code, setCode] = useState(""),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false);
  const call = (b, m) => act(() => post("/api/admin/payroll", { id: run.id, ...b }), m);
  const draft = run.status === "draft",
    waits = run.status === "pending_approval",
    released = ["approved", "paying"].includes(run.status),
    mine = run.createdByUid === meUid,
    agreed = (run.approvals || []).some((a) => a.uid === meUid),
    decides = waits && canApprove && !mine && !agreed;
  const count = (...st) => run.lines.filter((l) => st.includes(l.payStatus) && l.calc.net > 0).length,
    toPay = count("pending", "failed"),
    withPaystack = count("sending", "queued");
  const cur = open && run.lines.find((l) => l.uid === open);
  const openLine = (uid) => {
    setOpen(uid);
    setAdj(
      (run.lines.find((l) => l.uid === uid).adjustments || []).map((a) => ({ ...a, amount: plainMoney(a.amount) }))
    );
  };
  // Approving and paying both need the second sign-in step, like any other money that leaves.
  const withCode = async () => {
    setSending(true);
    setError("");
    try {
      const r = await post(
        "/api/admin/payroll",
        asking === "approve"
          ? { id: run.id, action: "run.approve", code }
          : { id: run.id, action: "run.disburse", method: "paystack", code }
      );
      play("success", { voice: "admin" });
      toast.success(r.message);
      setAsking("");
      setCode("");
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
    }
    setSending(false);
  };
  const sendBack = async () => {
    const note = await dialogs.prompt({
      title: "Send it back?",
      label: `What should ${run.createdBy} change?`,
      confirmLabel: "Send back",
    });
    if (note !== null && note !== undefined) call({ action: "run.return", note });
  };
  const submit = async () => {
    if (
      await dialogs.confirm({
        title: "Ask for approval?",
        message: "Each account name is checked with the bank first. You can take it back until it is approved.",
        confirmLabel: "Ask for approval",
      })
    )
      call({ action: "run.submit" }, "Sent for approval.");
  };
  const cancel = async () => {
    if (
      await dialogs.confirm({
        title: "Cancel this pay run?",
        message: "Nobody is paid. You can prepare the month again.",
        confirmLabel: "Cancel the run",
        cancelLabel: "Keep it",
        danger: true,
      })
    )
      call({ action: "run.cancel" }, "Cancelled. Nobody was paid.");
  };
  const byHand = async () => {
    const reference = await dialogs.prompt({
      title: "Mark everyone as paid?",
      message: "Only after you have paid them another way.",
      label: "Reference (optional)",
      confirmLabel: "Mark as paid",
    });
    if (reference !== null && reference !== undefined) call({ action: "run.disburse", method: "manual", reference });
  };
  const [word, tone] = STATE[run.status] || STATE.draft;
  const extra = run.totals.deductions || run.totals.employer;

  return (
    <div className="max-w-2xl pb-24 sm:pb-0">
      <section className="mb-3 rounded-[28px] bg-band p-5 text-on-band">
        <p className="text-[13px] text-on-band/75">{hero.label}</p>
        <Money value={hero.amount} className="mt-1.5 block text-[40px]" />
        {hero.note && <p className="mt-1.5 text-[13px] text-on-band/75">{hero.note}</p>}
      </section>
      {!["pending_approval", "paid"].includes(run.status) && (
        <p className="mb-3 px-1">
          <Badge tone={tone} dot>
            {word}
          </Badge>
        </p>
      )}
      {draft && v.returnNote && (
        <p className="mb-3 rounded-card bg-warning-bg p-4 text-warning-fg">Sent back. {v.returnNote}</p>
      )}
      <Items label="People to pay">
        {rows.map((r) => (
          <Item
            key={r.uid}
            onClick={() => openLine(r.uid)}
            icon="user"
            title={r.name}
            sub={r.sub}
            value={naira(r.net)}
            status={r.status}
            statusTone={r.tone}
          />
        ))}
      </Items>
      {extra ? (
        <Lines
          className="mt-3 rounded-card bg-card p-[18px] shadow-sm"
          rows={[
            ["Pay before deductions", naira(k(run.totals.gross))],
            ["Deductions", naira(k(run.totals.deductions))],
            ...(run.totals.employer ? [["The company pays on top", naira(k(run.totals.employer))]] : []),
          ]}
        />
      ) : null}
      {waits && !decides && (
        <>
          {required > 1 && (
            <p className="mt-3 px-2 text-[13px] text-muted">
              {run.approvals.length} of {required} approvals so far.
            </p>
          )}
          <Approver names={approvers} note="Nobody is paid before that" nobody="Nobody else can approve pay yet." />
        </>
      )}
      {released && !paystack && (
        <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
          Paystack is not set up to send money yet. Pay with the bank file, then mark the run as paid.
        </p>
      )}
      {v.needsSecondStep && (decides || (released && paystack && toPay > 0)) && (
        <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
          Before you can approve or pay, turn on your second sign-in step.{" "}
          <a href="/admin/me#security" className="font-semibold underline">
            Turn it on
          </a>
        </p>
      )}
      {run.status !== "paid" && run.status !== "cancelled" && (
        <Hint icon="shield" className="mt-4 px-2">
          Each person is paid once. If one payment is slow, it is checked with Paystack before anyone can try again.
        </Hint>
      )}

      {run.status !== "cancelled" && run.lines.length > 0 && (
        <div className="mt-4">
          <PaperMenu
            href={`/api/papers/list/payrun?id=${run.id}`}
            label="Save or print the pay run"
            title={run.label}
            className="!border-card !bg-card"
          />
        </div>
      )}
      {released && (canDisburse || canApprove) && (
        <>
          <Head title="Another way" />
          <Items label="Other ways to pay">
            <Item
              file={`/api/admin/payroll/${run.id}/csv`}
              icon="file"
              title="Bank file"
              sub="Names, accounts and amounts, to pay from the bank’s own app"
            />
            {canDisburse && toPay > 0 && (
              <Item onClick={byHand} icon="check" title="Mark everyone as paid" sub="After paying them another way" />
            )}
          </Items>
        </>
      )}

      {decides ? (
        <StickyBar>
          <Button variant="outline" className="flex-1" disabled={busy} onClick={sendBack}>
            Send back
          </Button>
          <Button className="flex-1" disabled={busy || v.needsSecondStep} onClick={() => setAsking("approve")}>
            Approve
          </Button>
        </StickyBar>
      ) : draft && canPrepare ? (
        <StickyBar>
          <Button variant="outline" className="flex-1" disabled={busy} onClick={cancel}>
            Cancel run
          </Button>
          <Button className="flex-[1.25] whitespace-nowrap !px-3" loading={busy} disabled={busy} onClick={submit}>
            Ask for approval
          </Button>
        </StickyBar>
      ) : waits && mine ? (
        <StickyBar>
          <Button variant="outline" className="flex-1" disabled={busy} onClick={() => call({ action: "run.return" })}>
            Take it back
          </Button>
        </StickyBar>
      ) : released && paystack && toPay > 0 && (canDisburse || canApprove) ? (
        <StickyBar>
          <Button
            className="flex-1"
            disabled={busy || v.needsSecondStep || hero.short > 0}
            onClick={() => setAsking("pay")}
          >
            {count("failed") ? "Try the failed ones again" : "Pay now"}
          </Button>
        </StickyBar>
      ) : released && paystack && withPaystack > 0 && canDisburse ? (
        <StickyBar>
          <Button
            variant="outline"
            icon="refresh"
            className="flex-1"
            loading={busy}
            disabled={busy}
            onClick={() => call({ action: "run.check" })}
          >
            Check again
          </Button>
        </StickyBar>
      ) : null}

      <CodeBox
        open={!!asking}
        title={
          asking === "approve" && run.approvals.length + 1 < required
            ? "Approve this pay?"
            : `Pay ${naira(hero.amount)} now?`
        }
        text={
          !paystack
            ? "Payslips are made. Then Finance pays with the bank file."
            : hero.short
              ? `Paystack is short by ${naira(hero.short)}, so nobody is paid until it is added.`
              : `${hero.label.replace(/^To pay /, "")}, from Paystack. It cannot be called back.`
        }
        label="Code from your authenticator app"
        action={asking === "approve" ? "Approve" : "Pay now"}
        {...{ code, setCode, error, busy: sending }}
        onClose={() => (setAsking(""), setError(""))}
        onDone={withCode}
      />

      <Drawer open={!!cur} onClose={() => setOpen(null)} title={cur?.name || ""} width="sm:max-w-lg">
        {cur && (
          <div className="space-y-5">
            <Lines
              rows={[
                ["Basic pay", naira(k(cur.calc.basic))],
                ...(cur.allowances || []).map((a) => [a.label, naira(a.amount)]),
                ...(cur.adjustments || [])
                  .filter((a) => a.kind === "earning")
                  .map((a) => [`${a.label} (extra)`, naira(a.amount)]),
                ...cur.calc.deductions.map((d) => [d.label, `−${naira(k(d.amount))}`]),
                ["They receive", naira(k(cur.calc.net))],
                ...(cur.bank?.accountNumber
                  ? [
                      ["Account", `${cur.bank.bankName || "Bank"}, ${cur.bank.accountNumber}`],
                      ...(cur.bank.accountName ? [["Name at the bank", cur.bank.accountName]] : []),
                    ]
                  : []),
              ]}
            />
            {cur.calc.employer.length > 0 && (
              <p className="text-sm text-muted">
                The company pays on top: {cur.calc.employer.map((e) => `${e.label} ${naira(k(e.amount))}`).join(", ")}
              </p>
            )}
            {cur.error && <p className="rounded-xl bg-danger-bg p-3 text-sm text-danger-fg">{cur.error}</p>}
            {draft && canPrepare && (
              <div className="space-y-3">
                <p className="field-label !mb-0">Only this month</p>
                {adj.map((a, i) => (
                  <div key={i} className="grid gap-2 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[1fr_110px_130px_auto]">
                    <TextInput
                      aria-label="What it is"
                      placeholder="Bonus"
                      value={a.label}
                      onChange={(e) => setAdj(adj.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))}
                    />
                    <MoneyInput
                      aria-label="Amount"
                      placeholder="₦"
                      value={a.amount}
                      onChange={(typed) => setAdj(adj.map((x, n) => (n === i ? { ...x, amount: typed } : x)))}
                    />
                    <Select
                      value={a.kind === "deduction" ? (a.type === "advance" ? "advance" : "deduction") : "earning"}
                      onChange={(x) =>
                        setAdj(
                          adj.map((y, n) =>
                            n === i
                              ? {
                                  ...y,
                                  kind: x === "earning" ? "earning" : "deduction",
                                  type: x === "advance" ? "advance" : "other",
                                }
                              : y
                          )
                        )
                      }
                      ariaLabel="Kind"
                      options={[
                        { value: "earning", label: "Extra pay" },
                        { value: "deduction", label: "Take off" },
                        { value: "advance", label: "Loan repayment" },
                      ]}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${a.label || "this line"}`}
                      onClick={() => setAdj(adj.filter((_, n) => n !== i))}
                    >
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
                      const adjustments = adj
                        .filter((a) => a.label && num(a.amount) > 0)
                        .map((a) => ({
                          label: a.label,
                          amount: num(a.amount),
                          kind: a.kind,
                          ...(a.kind === "deduction" ? { type: a.type === "advance" ? "advance" : "other" } : {}),
                        }));
                      if (await call({ action: "run.adjust", uid: cur.uid, adjustments }, "Saved.")) setOpen(null);
                    }}
                  >
                    Save
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || run.lines.length < 2}
                    onClick={async () => {
                      if (
                        (await dialogs.confirm({
                          title: `Leave ${cur.name} out this month?`,
                          confirmLabel: "Leave out",
                          danger: true,
                        })) &&
                        (await call({ action: "run.remove", uid: cur.uid }, "Left out of this month."))
                      )
                        setOpen(null);
                    }}
                  >
                    Leave out this month
                  </Button>
                </div>
              </div>
            )}
            {released && canDisburse && ["pending", "failed"].includes(cur.payStatus) && cur.calc.net > 0 && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={async () => {
                  const reference = await dialogs.prompt({
                    title: `Mark ${cur.name} as paid?`,
                    message: "Only after you have paid them another way.",
                    label: "Reference (optional)",
                    confirmLabel: "Mark as paid",
                  });
                  if (
                    reference !== null &&
                    reference !== undefined &&
                    (await call({ action: "run.markPaid", uid: cur.uid, reference }, "Marked as paid."))
                  )
                    setOpen(null);
                }}
              >
                Mark as paid another way
              </Button>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
