"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";

/** Deposit or the whole job: the client chooses before paying. Choosing the whole job swaps the deposit invoice
 *  for one full invoice, then opens its pay page. */
export default function PayChoice({ number, jobRef, k, deposit, full, depositLabel }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pickFull = async () => {
    setBusy(true);
    setError("");
    try {
      const j = await post("/api/public/action", { action: "pay_in_full", ref: jobRef, k, number });
      router.push(j.payUrl);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  const opt = "flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition-colors";
  return (
    <fieldset className="mb-6 space-y-2" aria-busy={busy}>
      <legend className="mb-2 text-sm font-medium">How much would you like to pay now?</legend>
      <div className={`${opt} border-2 border-fg`} aria-current="true">
        <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-2 border-fg">
          <span className="h-2 w-2 rounded-full bg-fg" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{depositLabel}</span>
          <span className="block text-sm text-muted">Pay the rest when the job is ready.</span>
        </span>
        <span className="num font-semibold">{deposit}</span>
      </div>
      <button type="button" className={`${opt} border-line hover:border-fg/40`} onClick={pickFull} disabled={busy}>
        <span className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-line" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{busy ? "Switching to the full amount…" : "Pay the full amount"}</span>
          <span className="block text-sm text-muted">Nothing more to pay later.</span>
        </span>
        <span className="num font-semibold">{full}</span>
      </button>
      {error && <p className="text-sm text-danger-fg">{error}</p>}
    </fieldset>
  );
}
