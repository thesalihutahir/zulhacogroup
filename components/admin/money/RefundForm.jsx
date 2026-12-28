"use client";
import { useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Field, Select, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import { num, show } from "@/components/admin/jobs/TakePayment";
import AmountInput from "./AmountInput";
import Approver from "./Approver";
import ProveBox from "./ProveBox";

/** `alone`: the CEO or CFO, who confirm with their password instead of asking someone. */
export default function RefundForm({ payment: p, approvers, reasons, alone, email }) {
  const router = useRouter(),
    toast = useToast();
  const [amount, setAmount] = useState(show(p.max)),
    [why, setWhy] = useState(""),
    [other, setOther] = useState(""),
    [proving, setProving] = useState(false),
    [maybeSent, setMaybeSent] = useState(false), // no answer came back: a second try could pay twice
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
  const refund = async (proof) => {
    try {
      const r = await post("/api/admin/payments", {
        action: "refund.send",
        paymentId: p.id,
        amount: num(amount),
        reason,
        ...proof,
      });
      play("success", { voice: "admin" });
      toast.success(r.message);
      router.push("/admin/finance/payments");
    } catch (e) {
      play("error", { voice: "admin" });
      if (["bad_password", "need_password"].includes(e.code)) throw e; // shown in the box, to try again
      setProving(false);
      if (e.noAnswer) setMaybeSent(true);
      else setError(e.message);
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
          {(f) => <AmountInput {...f} value={amount} onChange={setAmount} />}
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
      {alone ? (
        <Hint icon="lock" className="mt-4 px-2">
          You will confirm with your password. The other director is told.
        </Hint>
      ) : (
        <Approver
          names={approvers}
          note="Another person approves every refund"
          nobody="Nobody else can approve a refund yet."
        />
      )}
      <Hint className="mt-4 px-2">The first payment stays in the records. The refund is added beside it.</Hint>
      {maybeSent && (
        <p role="alert" className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
          No answer came back, so the refund may already be on its way. Do not send it again.{" "}
          <a href="/admin/finance/payments" className="font-semibold underline">
            See what happened
          </a>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-card bg-danger-bg p-4 text-danger-fg">
          {error}
        </p>
      )}
      <StickyBar>
        <Button
          className="flex-1"
          loading={busy}
          disabled={
            busy || maybeSent || !(num(amount) > 0) || over || reason.length < 3 || (!alone && !approvers.length)
          }
          onClick={alone ? () => setProving(true) : ask}
        >
          {alone ? "Refund" : "Ask for approval"}
        </Button>
      </StickyBar>
      <ProveBox
        open={proving}
        title={`Refund ${naira(num(amount))}?`}
        text={`To ${p.name}. It cannot be called back.`}
        email={email}
        action="Refund now"
        onClose={() => setProving(false)}
        onDone={refund}
      />
    </div>
  );
}
