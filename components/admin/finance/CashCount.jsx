"use client";
import { useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Field, TextInput } from "@/components/ui/forms";
import { Head, Item, Items } from "@/components/ui/rows";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { Hint } from "@/components/admin/jobs/parts";
import { num, show } from "@/components/admin/jobs/TakePayment";

export default function CashCount({ books, counts, checks }) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const [counted, setCounted] = useState(""),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const typed = counted !== "",
    diff = Math.round((num(counted) - books) * 100) / 100;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await post("/api/admin/cash-count", { counted: num(counted), reason: diff ? reason : "" });
      play("success", { voice: "admin" });
      toast.success(r.says ? `Count saved, ${r.says}. Finance has been told.` : "Count saved. It matches.");
      setCounted("");
      setReason("");
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
    }
    setBusy(false);
  };
  const sort = async (c) => {
    const answer = await dialogs.prompt({
      title: "What was the difference?",
      label: "What happened",
      message: "Your answer stays with the count. Record any missing payment or spending in the usual place.",
      confirmLabel: "Save",
    });
    if (!answer) return;
    try {
      await post("/api/admin/cash-count", { action: "sorted", id: c.id, answer });
      play("success", { voice: "admin" });
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      toast.error(e.message);
    }
  };
  return (
    <div className="max-w-2xl pb-20 sm:pb-0">
      <div className="soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm">
        <p className="flex items-baseline justify-between gap-4">
          <span className="text-muted">Our books say</span>
          <span className="text-lg font-semibold tabular-nums">{naira(books)}</span>
        </p>
        <Field label="Cash you counted">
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
                value={counted}
                onChange={(e) => {
                  setCounted(show(e.target.value));
                  setError("");
                }}
              />
            </div>
          )}
        </Field>
        {typed && diff !== 0 && (
          <Field label="Why is it different?">
            {(p) => (
              <TextInput
                {...p}
                autoComplete="off"
                value={reason}
                maxLength={300}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </Field>
        )}
      </div>
      <div aria-live="polite">
        {typed && diff !== 0 && (
          <Hint icon="alert" className="mt-3 px-1">
            {naira(Math.abs(diff))} {diff < 0 ? "short" : "over"}. This goes to Finance to look at. Your count is saved
            either way.
          </Hint>
        )}
        {typed && diff === 0 && (
          <Hint icon="check" className="mt-3 px-1">
            It matches the books.
          </Hint>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-card bg-danger-bg p-4 text-danger-fg">
          {error}
        </p>
      )}
      <StickyBar>
        <Button
          className="flex-1"
          loading={busy}
          disabled={busy || !typed || (diff !== 0 && reason.trim().length < 3)}
          onClick={save}
        >
          Save count
        </Button>
      </StickyBar>
      {counts.length > 0 && (
        <>
          <Head title={checks ? "Last counts" : "Your last counts"} />
          <Items label="Last counts">
            {counts.map((c) => (
              <Item
                key={c.id}
                icon="coins"
                tone={c.tone === "warning" ? "warning" : ""}
                title={c.canSort ? `${naira(c.counted)}, ${c.status}` : naira(c.counted)}
                sub={c.sub}
                status={c.canSort ? undefined : c.status}
                statusTone={c.tone}
              >
                {c.canSort && (
                  <Button size="sm" variant="soft" onClick={() => sort(c)}>
                    Sort it
                  </Button>
                )}
              </Item>
            ))}
          </Items>
        </>
      )}
      {checks && (
        <Items label="More" className="mt-3">
          <Item
            href="/admin/finance/records?tab=cash"
            icon="bank"
            title="Move or spend cash"
            sub="Take cash to the bank, or pay for something small"
          />
        </Items>
      )}
    </div>
  );
}
