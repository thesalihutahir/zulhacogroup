"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { Avatar, Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Field, Select, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import { num, show } from "@/components/admin/jobs/TakePayment";

const first = (n) => String(n).split(/[\s@]/)[0];

export default function RefundForm({ payment: p, approvers, reasons }) {
  const router = useRouter(),
    toast = useToast();
  const [amount, setAmount] = useState(show(p.max)),
    [why, setWhy] = useState(""),
    [other, setOther] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const own = why === reasons[reasons.length - 1],
    reason = own ? other.trim() : why,
    over = num(amount) > p.max;
  const ask = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await post("/api/admin/payments", { action: "refund", paymentId: p.id, amount: num(amount), reason });
      play("success", { voice: "admin" });
      toast.success(r.message);
      router.push("/admin/finance/payments");
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
      setBusy(false);
    }
  };
  if (!p.max)
    return (
      <p className="rounded-card bg-card p-[18px] shadow-sm">
        All of this payment has been returned, or is waiting to be.
      </p>
    );
  return (
    <div className="pb-20 sm:pb-0">
      <div className="soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm">
        <Field
          label="Amount to return"
          hint={`Up to ${naira(p.max)} can be returned`}
          error={over ? `Only ${naira(p.max)} can be returned` : ""}
        >
          {(f) => (
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[1.75rem] font-bold">
                ₦
              </span>
              <input
                {...f}
                className="input !min-h-[64px] !pl-11 !text-[1.75rem] font-bold tabular-nums tracking-[-0.02em]"
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(e) => setAmount(show(e.target.value))}
              />
            </div>
          )}
        </Field>
        <Field label="Why?">
          {(f) => (
            <Select
              id={f.id}
              value={why}
              onChange={setWhy}
              ariaLabel="Why?"
              placeholder="Choose a reason"
              options={reasons.map((r) => ({ value: r, label: r }))}
            />
          )}
        </Field>
        {own && (
          <Field label="What happened?">
            {(f) => <TextInput {...f} value={other} maxLength={300} onChange={(e) => setOther(e.target.value)} />}
          </Field>
        )}
        <Lines
          className="pt-1"
          rows={[
            ["Goes back to", p.back],
            [
              "Paystack ref",
              <span key="r" className="break-all">
                {p.reference}
              </span>,
            ],
            ...(p.fee ? [["Fee we lose", naira(p.fee)]] : []),
          ]}
        />
      </div>
      {approvers.length ? (
        <div className="mt-3 flex items-center gap-3 rounded-card bg-card p-4 shadow-sm">
          <Avatar name={approvers[0]} size={42} />
          <span>
            <span className="block text-[15px] font-semibold">{approvers.map(first).join(" or ")} will approve it</span>
            <span className="block text-[13px] text-muted">Refunds always need a second person</span>
          </span>
        </div>
      ) : (
        <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
          Nobody else can approve a refund yet. Give a second person that switch under Settings, Staff and positions.
        </p>
      )}
      <Hint className="mt-4 px-2">The first payment stays in the records. The refund is added beside it.</Hint>
      {error && (
        <p role="alert" className="mt-3 rounded-card bg-danger-bg p-4 text-danger-fg">
          {error}
        </p>
      )}
      <StickyBar>
        <Button
          className="flex-1"
          loading={busy}
          disabled={busy || !(num(amount) > 0) || over || reason.length < 3 || !approvers.length}
          onClick={ask}
        >
          Ask for approval
        </Button>
      </StickyBar>
    </div>
  );
}
