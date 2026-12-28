"use client";
import { play } from "@/lib/sound";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { Button, Icon, Spinner } from "@/components/ui/core";
import { Checkbox } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

const naira = (kobo) =>
  "₦" + (kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: kobo % 100 ? 2 : 0, maximumFractionDigits: 2 });
const OPTIONS = [
  ["transfer", "Bank transfer", "bank", "Send from any Nigerian bank app to a one-time account. Confirmed in seconds."],
  ["ussd", "USSD (GTBank *737#)", "hash", "Dial a code from your GTBank line. No internet needed."],
  ["card", "Debit card", "card", "Visa, Mastercard or Verve, in Paystack's secure window."],
];

function loadPaystack() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.PaystackPop) return Promise.resolve(window.PaystackPop);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://js.paystack.co/v2/inline.js";
    s.async = true;
    s.onload = () => (window.PaystackPop ? res(window.PaystackPop) : rej(new Error("Paystack did not load")));
    s.onerror = () => rej(new Error("Could not reach Paystack. Check your connection and try again."));
    document.head.appendChild(s);
  });
}
function Copy({ value, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(String(value));
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {}
      }}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-panel px-3 text-sm font-medium text-fg"
      aria-label={`Copy ${label}`}
    >
      <Icon name={done ? "check" : "copy"} size={15} />
      {done ? "Copied" : "Copy"}
    </button>
  );
}
function Countdown({ until }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, new Date(until).getTime() - now),
    m = Math.floor(left / 60000),
    s = Math.floor((left % 60000) / 1000);
  return <span className="num">{left ? `${m}:${String(s).padStart(2, "0")}` : "expired"}</span>;
}

/**
 * Our own payment page. Bank transfer and USSD happen right here; card opens Paystack's popup (card details never touch our site).
 * The page keeps asking our server until Paystack confirms, then shows the paid state.
 */
export default function Checkout({
  payable,
  amountKobo,
  methods,
  cards = [],
  canSaveCard = false,
  recurring = false,
  manualBanks = [],
  doneHref,
  doneLabel,
}) {
  const toast = useToast();
  const [method, setMethod] = useState(
    recurring ? "card" : methods.transfer ? "transfer" : methods.ussd ? "ussd" : "card"
  );
  const [busy, setBusy] = useState(false),
    [live, setLive] = useState(null),
    [state, setState] = useState("choose"),
    [save, setSave] = useState(false);
  const poll = useRef(null);
  useEffect(() => () => clearTimeout(poll.current), []);

  const watch = (reference, quiet = false) => {
    clearTimeout(poll.current);
    const tick = async (n) => {
      try {
        const r = await fetch(`/api/pay/status?ref=${encodeURIComponent(reference)}`, { cache: "no-store" }).then((x) =>
          x.json()
        );
        if (r.status === "success") {
          setState("paid");
          play("payment");
          return;
        }
        if (["failed", "abandoned", "reversed"].includes(r.status)) {
          setState("failed");
          return;
        }
        if (["needs_review", "review", "amount_mismatch", "mismatch", "resolved"].includes(r.status)) {
          setState("review");
          return;
        }
      } catch {}
      if (n < 240) poll.current = setTimeout(() => tick(n + 1), n < 12 ? 5000 : 10000);
    };
    if (!quiet) setState("waiting");
    tick(0);
  };
  const back = () => {
    clearTimeout(poll.current);
    setState("choose");
    setLive(null);
  };

  async function start(m = method, card) {
    setBusy(true);
    try {
      const r = await post("/api/pay/start", { ...payable, method: m, card, saveCard: save });
      setLive(r);
      setBusy(false);
      if (r.method === "card") {
        const Pop = await loadPaystack(),
          pop = new Pop();
        pop.resumeTransaction(r.accessCode, {
          onSuccess: () => watch(r.reference),
          onCancel: () => {
            toast.info("Payment window closed. You can try again or choose another option.");
            setState("choose");
          },
          onError: (e) => {
            toast.error(e?.message || "The card window could not open.");
            setState("choose");
          },
        });
        return;
      }
      if (r.method === "saved") {
        if (r.status === "success") {
          setState("paid");
          play("payment");
        } else watch(r.reference);
        return;
      }
      setState("showing");
      watch(r.reference, true);
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  }

  if (state === "paid")
    return (
      <div className="animate-scale-in py-6 text-center">
        <span className="mx-auto mb-5 grid h-20 w-20 place-items-center rounded-full bg-success-bg text-success-fg">
          <Icon name="success" size={40} />
        </span>
        <h2 className="mb-2">Payment received.</h2>
        <p className="mx-auto mb-7 max-w-sm text-muted">
          {naira(amountKobo)} confirmed{recurring ? ", and your monthly gift is set up" : ""}. Paystack emails you a
          receipt.
        </p>
        {doneHref && <Button href={doneHref}>{doneLabel || "Done"}</Button>}
      </div>
    );
  if (state === "review")
    return (
      <div className="py-6 text-center">
        <span className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-warning-bg text-warning-fg">
          <Icon name="info" size={30} />
        </span>
        <h2 className="mb-2">We received your payment.</h2>
        <p className="mx-auto max-w-sm text-muted">
          Our team is applying it to your account and will confirm shortly. You do not need to pay again.
        </p>
      </div>
    );
  if (state === "waiting")
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <Spinner size={32} />
        <p className="font-medium">Confirming your payment…</p>
        <p className="max-w-xs text-sm text-muted">This usually takes a few seconds. Please keep this page open.</p>
      </div>
    );

  if (state === "showing" && live?.method === "transfer")
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-tint p-5">
          <p className="mb-4 text-sm text-muted">
            Transfer exactly <span className="num font-semibold text-fg">{naira(live.amountKobo)}</span> to:
          </p>
          <dl className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <dt className="text-xs text-muted">Account number</dt>
                <dd className="num text-2xl font-semibold tracking-wide">{live.accountNumber}</dd>
              </div>
              <Copy value={live.accountNumber} label="account number" />
            </div>
            <div>
              <dt className="text-xs text-muted">Bank</dt>
              <dd className="font-medium">{live.bank}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Account name</dt>
              <dd className="font-medium">{live.accountName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <dt className="text-xs text-muted">Amount</dt>
                <dd className="num font-semibold">{naira(live.amountKobo)}</dd>
              </div>
              <Copy value={(live.amountKobo / 100).toFixed(2)} label="amount" />
            </div>
          </dl>
        </div>
        <p className="flex items-center gap-2 text-sm text-muted">
          <Icon name="clock" size={16} />
          This account works once, for this payment only. It expires in <Countdown until={live.expiresAt} />.
        </p>
        <div className="flex items-center gap-3 rounded-xl border border-line p-4" role="status">
          <Spinner size={18} />
          <p className="text-sm">Waiting for your transfer. This page updates by itself once it arrives.</p>
        </div>
        <button type="button" onClick={back} className="text-sm font-medium text-link underline">
          Choose another way to pay
        </button>
      </div>
    );
  if (state === "showing" && live?.method === "ussd")
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-tint p-5 text-center">
          <p className="mb-2 text-sm text-muted">Dial this from the phone number linked to your GTBank account</p>
          <p className="num mb-4 break-all text-3xl font-semibold tracking-wide">{live.code}</p>
          <div className="flex justify-center gap-2">
            <Button href={`tel:${String(live.code).replace(/#/g, "%23")}`} icon="phone">
              Dial now
            </Button>
            <Copy value={live.code} label="USSD code" />
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-line p-4" role="status">
          <Spinner size={18} />
          <p className="text-sm">
            Waiting for confirmation. Approve the payment on your phone; this page updates by itself.
          </p>
        </div>
        <button type="button" onClick={back} className="text-sm font-medium text-link underline">
          Choose another way to pay
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      {state === "failed" && (
        <p className="flex items-start gap-2 rounded-xl bg-danger-bg p-3 text-sm text-danger-fg" role="alert">
          <Icon name="error" size={18} className="mt-0.5" />
          That payment did not go through. If your bank shows the money has left your account, contact us before paying
          again. Otherwise, try again or choose another option.
        </p>
      )}
      {cards.length > 0 && !recurring && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted">Your saved cards</p>
          {cards.map((c) => (
            <button
              key={c.signature}
              type="button"
              disabled={busy}
              onClick={() => start("saved", c.signature)}
              className="flex w-full items-center gap-3 rounded-xl border border-line bg-card p-4 text-left transition hover:border-primary disabled:opacity-60"
            >
              <Icon name="card" size={22} className="text-link" />
              <span className="flex-1 font-medium">
                {c.brand} •••• {c.last4}
                <span className="ml-2 text-sm font-normal text-muted">expires {c.exp}</span>
              </span>
              <span className="text-sm font-semibold text-link">Pay {naira(amountKobo)}</span>
            </button>
          ))}
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium text-muted">
          {cards.length ? "Or pay another way" : "How would you like to pay?"}
        </legend>
        {OPTIONS.filter(([id]) => (recurring ? id === "card" : methods[id])).map(([id, label, icon, hint]) => (
          <label
            key={id}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition ${method === id ? "border-primary bg-tint" : "border-line bg-card hover:border-fg/30"}`}
          >
            <input
              type="radio"
              name="method"
              value={id}
              checked={method === id}
              onChange={() => setMethod(id)}
              className="mt-1 h-4 w-4"
            />
            <Icon name={icon} size={22} className="mt-0.5 text-link" />
            <span className="flex-1">
              <span className="block font-semibold">{label}</span>
              <span className="block text-sm text-muted">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {method === "card" && canSaveCard && !recurring && (
        <Checkbox
          checked={save}
          onChange={setSave}
          label="Save this card for faster payment next time (Paystack keeps the card; we keep only a reference to it)"
        />
      )}
      {recurring && (
        <p className="text-sm text-muted">
          Your card will be charged {naira(amountKobo)} every month. Paystack emails you a link to stop it at any time.
        </p>
      )}
      <Button size="lg" block loading={busy} icon="lock" onClick={() => start()}>
        {method === "card"
          ? `Pay ${naira(amountKobo)} by card`
          : method === "ussd"
            ? "Get my USSD code"
            : "Show the account to pay into"}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
        <Icon name="shield" size={14} />
        Payments are processed by Paystack. We never see or store your card number.
      </p>
      {manualBanks.length > 0 && !recurring && (
        <details className="rounded-xl border border-line p-4 text-sm">
          <summary className="cursor-pointer font-medium">Prefer to pay into our bank account directly?</summary>
          <p className="mt-2 text-muted">
            Use your invoice number as the narration. Our team confirms it, which can take longer.
          </p>
          <ul className="mt-2 space-y-1">
            {manualBanks.map((b) => (
              <li key={b.accountNumber}>
                <span className="font-medium">{b.bank}</span> · <span className="num">{b.accountNumber}</span> ·{" "}
                {b.accountName}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
