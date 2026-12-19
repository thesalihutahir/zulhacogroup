"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Icon } from "@/components/ui/core";
import { useToast, useDialogs } from "@/components/ui/feedback";

const money = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const bandBtn =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-base font-semibold no-underline transition-transform active:scale-[0.98] disabled:opacity-60";

function describe(t) {
  if (t.kind === "quote")
    return {
      title: `Your quote is ready`,
      line: `${t.job.title} · ${money(t.job.quote.total)}${t.job.quote.validUntil ? ` · valid until ${t.job.quote.validUntil}` : ""}`,
      ref: t.job.ref,
      world: t.job.division,
    };
  if (t.kind === "proof")
    return {
      title: "A proof needs your approval",
      line: `${t.job.title} · check it, then approve or ask for changes`,
      ref: t.job.ref,
      world: t.job.division,
    };
  return {
    title: `Invoice ${t.invoice.number} to pay`,
    line: `${money(t.invoice.outstanding)} due${t.invoice.due ? ` by ${t.invoice.due}` : ""}`,
    ref: t.invoice.ref,
    world: t.invoice.division,
  };
}

/** Hero card on the account home: the first thing that needs the customer, with its action. */
export default function NeedsYou({ todo }) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const [busy, setBusy] = useState("");
  if (!todo.length)
    return (
      <section className="rounded-hero bg-band p-6 text-on-band shadow-md sm:p-7">
        <p className="text-sm text-on-band/75">Needs you</p>
        <p className="mt-1 text-xl font-semibold">You’re all caught up.</p>
        <p className="mt-1 text-on-band/80">We’ll let you know when a quote, proof or invoice is ready.</p>
      </section>
    );
  const t = todo[0],
    d = describe(t);
  async function act(action, extra, ok) {
    setBusy(action);
    try {
      const r = await post("/api/public/action", { ref: t.job.ref, action, ...extra });
      toast.success(ok);
      // Accepting a quote raises the first bill: go straight to paying it.
      if (r?.payUrl) return router.push(r.payUrl);
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy("");
  }
  return (
    <section data-world={d.world} className="rounded-hero bg-band p-6 text-on-band shadow-md sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-on-band/75">
          <Icon name="bell" size={16} />
          Needs you
        </p>
        {todo.length > 1 && (
          <span className="rounded-full bg-on-band/15 px-2.5 py-0.5 text-sm tabular-nums">1 of {todo.length}</span>
        )}
      </div>
      <p className="mt-2 text-xl font-semibold">{d.title}</p>
      <p className="mt-1 text-on-band/80">{d.line}</p>
      <p className="mt-1 text-sm text-on-band/65">{d.ref}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        {t.kind === "quote" ? (
          <>
            <button
              type="button"
              disabled={!!busy}
              className={`${bandBtn} bg-on-band text-band`}
              onClick={async () =>
                (await dialogs.confirm({
                  title: `Accept quote for ${money(t.job.quote.total)}?`,
                  message: "Accepting places your order. You will then pay to start the work (the full amount for small jobs, otherwise a deposit).",
                  confirmLabel: "Accept and place order",
                })) && act("accept_quote", { quoteId: t.job.quote.id }, "Quote accepted. Taking you to payment…")
              }
            >
              <Icon name="check" size={18} />
              {busy === "accept_quote" ? "Accepting…" : "Accept"}
            </button>
            <a href={`/quote/${t.job.ref}`} className={`${bandBtn} bg-on-band/15 text-on-band`}>
              View quote
            </a>
            <button
              type="button"
              disabled={!!busy}
              className={`${bandBtn} text-on-band/85 underline-offset-4 hover:underline`}
              onClick={async () =>
                (await dialogs.confirm({
                  title: "Decline this quote?",
                  message: "You can still message us or ask for an updated quote.",
                  confirmLabel: "Decline",
                  danger: true,
                })) && act("reject_quote", { quoteId: t.job.quote.id }, "Quote declined.")
              }
            >
              Decline
            </button>
          </>
        ) : t.kind === "proof" ? (
          <a href={`/account/jobs/${t.job.ref}`} className={`${bandBtn} bg-on-band text-band`}>
            Review proof
          </a>
        ) : (
          <a
            href={`/invoice/${encodeURIComponent(t.invoice.number)}/pay`}
            className={`${bandBtn} bg-on-band text-band`}
          >
            Pay {money(t.invoice.outstanding)}
          </a>
        )}
      </div>
    </section>
  );
}
