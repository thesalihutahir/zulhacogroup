"use client";
import { useEffect, useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { naira, fmtWhen, waLink } from "@/lib/format";
import { play } from "@/lib/sound";
import { receiptMessage } from "@/lib/core/counter.js";
import { Button } from "@/components/ui/core";
import { FullPage, Modal } from "@/components/ui/overlay";
import { PaperMenu } from "@/components/docs/PaperButtons";
import { Field, TextInput, Select, Checkbox } from "@/components/ui/forms";
import { Choice, Done, Lines } from "./parts";

export const num = (v) => Number(String(v).replace(/[^\d.]/g, "")) || 0;
export const show = (v) => {
  const [a, b] = String(v)
    .replace(/[^\d.]/g, "")
    .split(".");
  return a ? Number(a).toLocaleString("en-NG") + (b !== undefined ? `.${b.slice(0, 2)}` : "") : "";
};

/**
 * Take money for a job. job: { orderId, name, what, owed, start } where `start` is the smallest amount that starts
 * the work (shown as a quick choice while nothing is paid). The receipt and the collection code follow in the same sheet.
 */
export default function TakePayment({ job, open, onClose }) {
  const router = useRouter();
  const [f, setF] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [used, setUsed] = useState(undefined), // undefined: not checked · null: free · { ref, amount }: used before
    [same, setSame] = useState(false),
    [receipt, setReceipt] = useState(null);
  useEffect(() => {
    if (!open) return;
    setF({ amount: show(job.owed), how: "transfer", bank: "transfer", reference: "" });
    setError("");
    setUsed(undefined);
    setSame(false);
    setReceipt(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- starts fresh each time it opens
  if (!open || !f) return null;

  const set = (k, v) => {
    setF((p) => ({ ...p, [k]: v }));
    setError("");
    if (k === "reference" || k === "how") {
      setUsed(undefined);
      setSame(false);
    }
  };
  const cash = f.how === "cash",
    amount = num(f.amount),
    tooMuch = amount > job.owed + 0.001,
    ready = amount > 0 && !tooMuch && (cash || f.reference.trim().length > 2) && (!used || same);
  const check = async () => {
    if (cash || f.reference.trim().length < 3) return;
    try {
      const r = await post(`/api/admin/orders/${job.orderId}`, { action: "reference", reference: f.reference });
      setUsed(r.used);
    } catch {
      // Saving checks it again, so a failed look-up here only loses the early warning.
    }
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await post(`/api/admin/orders/${job.orderId}`, {
        action: "payment",
        amount,
        method: f.how === "transfer" ? f.bank : f.how,
        reference: cash ? "" : f.reference.trim(),
        sameReference: same || undefined,
      });
      play("payment", { voice: "admin" });
      setReceipt(r.receipt);
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
      if (e.code === "reference_used") await check();
      if (e.code === "part_saved") router.refresh();
    }
    setBusy(false);
  };

  if (receipt) return <Receipt r={receipt} onClose={onClose} />;
  const quick = [
    { label: `All ${naira(job.owed)}`, value: job.owed },
    ...(job.start && job.start < job.owed ? [{ label: `To start ${naira(job.start)}`, value: job.start }] : []),
  ];
  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      dismissible={!busy}
      title="Take payment"
      footer={
        <Button block loading={busy} disabled={!ready} onClick={save}>
          {ready ? `Save ${naira(amount)}` : "Save payment"}
        </Button>
      }
    >
      <div className="soft-fields space-y-5">
        <p className="-mt-1 text-muted">
          {[job.name, job.what].filter(Boolean).join(", ")}. Owes {naira(job.owed)}.
        </p>
        <Field label="Amount" error={tooMuch ? `That is more than they owe. The most is ${naira(job.owed)}.` : ""}>
          {(p) => (
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[1.75rem] font-bold">
                ₦
              </span>
              <input
                {...p}
                className="input !min-h-[64px] !pl-[2.4rem] !text-[1.75rem] font-bold tabular-nums tracking-[-0.02em]"
                inputMode="decimal"
                autoComplete="off"
                value={f.amount}
                onChange={(e) => set("amount", show(e.target.value))}
              />
            </div>
          )}
        </Field>
        {quick.length > 1 && (
          <div className="-mt-2 flex flex-wrap gap-2">
            {quick.map((x) => (
              <Button key={x.label} size="sm" variant="soft" onClick={() => set("amount", show(x.value))}>
                {x.label}
              </Button>
            ))}
          </div>
        )}
        <Choice
          label="How did they pay?"
          value={f.how}
          onChange={(v) => set("how", v)}
          options={[
            { value: "cash", label: "Cash" },
            { value: "transfer", label: "Bank transfer" },
            { value: "pos", label: "POS card" },
          ]}
        />
        {f.how === "transfer" && (
          <Field label="Paid into">
            {(p) => (
              <Select
                {...p}
                value={f.bank}
                onChange={(v) => set("bank", v)}
                ariaLabel="Paid into"
                options={[
                  { value: "transfer", label: "Moniepoint" },
                  { value: "jaiz", label: "Jaiz" },
                ]}
              />
            )}
          </Field>
        )}
        {!cash && (
          <Field
            label={f.how === "pos" ? "Number on the POS slip (RRN)" : "Reference"}
            hint={used === null ? "Not used before." : used ? "" : "Finance uses it to match the bank statement."}
            error={used ? `Already used: ${naira(used.amount)} for ${used.ref}.` : ""}
          >
            {(p) => (
              <TextInput
                {...p}
                value={f.reference}
                autoComplete="off"
                autoCapitalize="characters"
                onChange={(e) => set("reference", e.target.value)}
                onBlur={check}
              />
            )}
          </Field>
        )}
        {used && (
          <Checkbox
            checked={same}
            onChange={setSame}
            label="Yes, the customer sent one payment for both jobs. I have checked the alert."
          />
        )}
        {error && !used && (
          <p role="alert" className="rounded-row bg-danger-bg p-3 text-sm text-danger-fg">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Money received: the collection code, what was paid, and the ways to hand the receipt over. */
function Receipt({ r, onClose }) {
  const first = r.name.split(" ")[0] || "The customer",
    paper = `/api/papers/invoice/${encodeURIComponent(String(r.number || "").replace(/^RCT/, "INV"))}`;
  return (
    <FullPage
      open
      onClose={onClose}
      label="Receipt"
      footer={
        <>
          <PaperMenu
            size="md"
            icon="printer"
            label="Print"
            title="Print the receipt"
            disabled={!r.invoiceId}
            papers={[
              {
                icon: "receipt",
                title: "Slip",
                sub: "For the small roll printer",
                href: `${paper}?view=slip`,
              },
              { icon: "file", title: "Full receipt", sub: "Half a page (A5)", href: `${paper}?view=receipt` },
            ]}
          />
          <Button icon="whatsapp" href={waLink(r.phone, receiptMessage(r))} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </Button>
        </>
      }
    >
      <Done title={`${naira(r.amount)} received`}>
        In the books. {r.owed > 0 ? `${naira(r.owed)} still owed.` : "Nothing left to pay."}
      </Done>
      {r.code && (
        <div className="mt-3 rounded-card bg-card p-[18px] text-center shadow-sm">
          <p className="text-[13px] text-muted">{first}’s collection code</p>
          <p className="mb-0.5 mt-2.5 text-[34px] font-bold leading-tight tracking-[0.12em] tabular-nums">{r.code}</p>
          <p className="text-[13px] text-muted">Shown on the receipt. Needed at pick-up.</p>
        </div>
      )}
      <Lines
        className="mt-3 rounded-card bg-card p-[18px] shadow-sm"
        rows={[
          r.number && ["Receipt", r.number],
          r.what && ["For", r.what],
          ["Paid by", r.method],
          r.into && r.method !== "Cash" && ["Paid into", r.into],
          r.reference && ["Reference", r.reference],
          ["Taken by", `${r.by}, ${fmtWhen(r.at)}`],
        ].filter(Boolean)}
      />
    </FullPage>
  );
}
