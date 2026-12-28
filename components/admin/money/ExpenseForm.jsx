"use client";
import { useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { guessSpend } from "@/lib/core/spend.js";
import PageHead from "@/components/shell/PageHead";
import { Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Field, Select, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";
import { Hint } from "@/components/admin/jobs/parts";
import { num } from "@/components/admin/jobs/TakePayment";
import AmountInput from "./AmountInput";
import BillDrop from "./BillDrop";

/** Add an expense (approved 27 Dec 2026): how much, what for, and where the money came from. The books do the rest. */
export default function ExpenseForm({ kinds, paidFrom, limit, always }) {
  const router = useRouter(),
    toast = useToast();
  const [amount, setAmount] = useState(""),
    [what, setWhat] = useState(""),
    [picked, setPicked] = useState(""),
    [from, setFrom] = useState("cash"),
    [bill, setBill] = useState(null),
    [adding, setAdding] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const kind = picked || guessSpend(what),
    n = num(amount),
    waits = !from || from === "jaiz" || always.includes(kind) || n > limit;
  const hint = !from
    ? "Nothing leaves until a director says yes."
    : from === "jaiz"
      ? "Money from Jaiz waits for both directors."
      : always.includes(kind)
        ? "Equipment waits for both directors."
        : limit
          ? `Above your spending limit of ${naira(limit)}, this waits for a director.`
          : "This waits for a director before it goes into the books.";
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await post("/api/admin/expenses", {
        action: "submit",
        expense: { amount: n, description: what.trim(), category: kind, paidFrom: from, bill },
      });
      play("success", { voice: "admin" });
      toast.success(r.message);
      router.push("/admin/finance/expenses");
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHead title="Add an expense" back={() => router.back()} />
      <div className="max-w-2xl pb-20 sm:pb-0">
        <div className="soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm">
          <Field label="Amount">{(f) => <AmountInput {...f} value={amount} onChange={setAmount} />}</Field>
          <Field label="What was it for?">
            {(f) => <TextInput {...f} value={what} maxLength={200} onChange={(e) => setWhat(e.target.value)} />}
          </Field>
          <Field label="Type" hint={!picked && kind ? "Chosen from what you typed" : ""}>
            {(f) => (
              <Select
                id={f.id}
                value={kind}
                onChange={setPicked}
                ariaLabel="Type"
                placeholder="Choose the kind of spending"
                options={kinds}
              />
            )}
          </Field>
          <Field label="Paid from">
            {(f) => <Select id={f.id} value={from} onChange={setFrom} ariaLabel="Paid from" options={paidFrom} />}
          </Field>
          <BillDrop value={bill} onChange={setBill} onBusy={setAdding} />
        </div>
        <Hint icon={waits && n > 0 ? "clock" : "info"} className="mt-4 px-2">
          {hint}
        </Hint>
        {error && (
          <p role="alert" className="mt-3 rounded-card bg-danger-bg p-4 text-danger-fg">
            {error}
          </p>
        )}
        <StickyBar>
          <Button
            className="flex-1"
            loading={busy}
            disabled={busy || adding || n <= 0 || what.trim().length < 3 || !kind}
            onClick={save}
          >
            {from ? "Save expense" : "Ask for approval"}
          </Button>
        </StickyBar>
      </div>
    </div>
  );
}
