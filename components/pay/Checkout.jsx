"use client";
import { play } from "@/lib/sound";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { Button, Icon, Spinner } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Item, Items } from "@/components/ui/rows";
import { Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/feedback";

const naira = (kobo) =>
  "₦" + (kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: kobo % 100 ? 2 : 0, maximumFractionDigits: 2 });
const WAY = { card: "card", transfer: "transfer", ussd: "USSD" };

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
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tint px-4 text-sm font-medium text-fg"
      aria-label={`Copy ${label}`}
    >
      <Icon name={done ? "check" : "copy"} size={15} />
      {done ? "Copied" : "Copy"}
    </button>
  );
}
/** The account to pay into and how much, each with its Copy button. */
const Facts = ({ banks, amountKobo }) => (
  <>
    {banks.map((b) => (
      <dl key={b.accountNumber} className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <dt className="text-sm text-muted">Account number</dt>
            <dd className="text-2xl font-bold tabular-nums tracking-wide">{b.accountNumber}</dd>
          </div>
          <Copy value={b.accountNumber} label="account number" />
        </div>
        <div>
          <dt className="text-sm text-muted">Bank</dt>
          <dd className="font-medium">{b.bank}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Account name</dt>
          <dd className="font-medium">{b.accountName}</dd>
        </div>
      </dl>
    ))}
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm text-muted">Amount</p>
        <p className="font-medium tabular-nums">{naira(amountKobo)}</p>
      </div>
      <Copy value={(amountKobo / 100).toFixed(2)} label="amount" />
    </div>
  </>
);
const Told = ({ icon, tone, title, children, action }) => (
  <div className="rounded-card bg-card px-6 py-9 text-center shadow-sm" role="status">
    <span className={`mx-auto mb-5 grid h-[72px] w-[72px] place-items-center rounded-[24px] ${tone}`}>
      <Icon name={icon} size={34} />
    </span>
    <h2 className="mb-2 !text-[25px] !font-bold !tracking-[-0.035em]">{title}</h2>
    <p className="mx-auto max-w-sm text-muted">{children}</p>
    {action && <div className="mt-6">{action}</div>}
  </div>
);
const Check = ({ on }) => (
  <Icon name={on ? "check" : "right"} size={on ? 22 : 16} className={`shrink-0 ${on ? "text-fg" : "text-muted"}`} />
);

/**
 * How the money is paid (approved 27 Dec 2026): Paystack's own secure window for card, transfer and USSD, or our bank
 * account, which a person confirms. The page keeps asking our server until Paystack confirms, then shows the paid state.
 */
export default function Checkout({
  payable,
  amountKobo,
  methods,
  account = false,
  cards = [],
  recurring = false,
  manualBanks = [],
  reference = "",
  note,
  doneHref,
  doneLabel,
}) {
  const toast = useToast();
  const [way, setWay] = useState(account ? "account" : "online"),
    [busy, setBusy] = useState(false),
    [state, setState] = useState("choose"),
    [bank, setBank] = useState(false),
    [own, setOwn] = useState(null),
    [got, setGot] = useState(null);
  const poll = useRef(null),
    top = useRef(null);
  useEffect(() => () => clearTimeout(poll.current), []);
  useEffect(() => {
    if (state !== "choose") top.current?.scrollIntoView({ block: "nearest" });
  }, [state]);

  // quiet: the customer closed Paystack's window. They may still have paid, so we keep looking without a word.
  const watch = (ref, quiet = false, query = `ref=${encodeURIComponent(ref)}`) => {
    clearTimeout(poll.current);
    const tick = async (n) => {
      try {
        const r = await fetch(`/api/pay/status?${query}`, { cache: "no-store" }).then((x) => x.json());
        if (r.status === "success") {
          setGot(r);
          setState("paid");
          play("payment");
          return;
        }
        if (["failed", "abandoned", "reversed"].includes(r.status) && !quiet) {
          setState("failed");
          return;
        }
        if (["needs_review", "review", "amount_mismatch", "mismatch", "resolved"].includes(r.status)) {
          setState("review");
          return;
        }
      } catch {}
      if (n < (quiet ? 60 : 240)) poll.current = setTimeout(() => tick(n + 1), n < 12 ? 5000 : 10000);
    };
    if (!quiet) setState("waiting");
    tick(0);
  };

  async function start() {
    clearTimeout(poll.current);
    setBusy(true);
    const saved = way !== "online";
    try {
      if (way === "account") {
        const a = await post("/api/pay/start", { ...payable, method: "account" });
        setOwn(a);
        setState("account");
        setBusy(false);
        const q = new URLSearchParams({ invoice: payable.number, k: payable.k || "", since: a.since });
        watch("", true, q.toString());
        return;
      }
      const r = await post("/api/pay/start", {
        ...payable,
        method: saved ? "saved" : recurring ? "card" : "online",
        card: saved ? way : undefined,
      });
      if (r.method === "saved") {
        setBusy(false);
        if (r.status === "success") {
          setState("paid");
          play("payment");
        } else watch(r.reference);
        return;
      }
      const Pop = await loadPaystack(),
        pop = new Pop();
      setBusy(false);
      pop.resumeTransaction(r.accessCode, {
        onSuccess: () => watch(r.reference),
        onCancel: () => watch(r.reference, true),
        onError: (e) => {
          toast.error(e?.message || "The payment window could not open.");
          setState("choose");
        },
      });
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  }

  const done = doneHref && (
    <Button href={doneHref} block>
      {doneLabel || "Done"}
    </Button>
  );
  if (state === "paid")
    return (
      <div ref={top} className="animate-scale-in">
        <Told icon="success" tone="bg-success-bg text-success-fg" title="Payment received" action={done}>
          {naira(got?.amountKobo || amountKobo)} confirmed
          {got?.part ? `. ${naira(amountKobo - got.amountKobo)} is still left to pay` : ""}
          {recurring ? ", and your monthly gift is set up" : ""}. Paystack emails you a receipt.
        </Told>
      </div>
    );
  if (state === "review")
    return (
      <div ref={top}>
        <Told icon="info" tone="bg-warning-bg text-warning-fg" title="We received your payment" action={done}>
          Our team is applying it to your account and will confirm shortly. You do not need to pay again.
        </Told>
      </div>
    );
  if (state === "waiting")
    return (
      <div
        ref={top}
        role="status"
        className="flex flex-col items-center gap-3 rounded-card bg-card px-6 py-10 text-center shadow-sm"
      >
        <Spinner size={32} />
        <p className="font-semibold">Confirming your payment…</p>
        <p className="max-w-xs text-sm text-muted">This usually takes a few seconds. Please keep this page open.</p>
      </div>
    );

  if (state === "account")
    return (
      <div ref={top} className="space-y-3">
        <section className="space-y-5 rounded-card bg-card p-5 shadow-sm sm:p-6">
          <h2 className="!text-[19px] !font-bold">Transfer to your account number</h2>
          <Facts banks={[own]} amountKobo={own.amountKobo} />
          <p className="text-sm text-muted">
            This number is yours, for paying Zulhaco only. You can save it in your bank app and use it for your next
            job.
          </p>
        </section>
        <p role="status" className="flex items-center gap-3 px-4 text-sm text-muted">
          <Spinner size={18} />
          Waiting for your transfer. This page changes by itself when it arrives, and you can also close it.
        </p>
        <Button
          variant="ghost"
          block
          onClick={() => {
            clearTimeout(poll.current);
            setState("choose");
          }}
        >
          Pay another way
        </Button>
      </div>
    );

  const on = Object.keys(WAY).filter((m) => (recurring ? m === "card" : methods[m] !== false)),
    names = on.map((m) => WAY[m]);
  const label = (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0]) || "";
  return (
    <div ref={top} className="space-y-3 pb-24 sm:pb-0">
      {state === "failed" && (
        <p className="flex items-start gap-2 rounded-card bg-danger-bg p-4 text-sm text-danger-fg" role="alert">
          <Icon name="error" size={18} className="mt-0.5 shrink-0" />
          That payment did not go through. If your bank shows the money has left your account, contact us before paying
          again. Otherwise, try again or choose another option.
        </p>
      )}
      <Items label="How to pay">
        {account && (
          <Pick
            on={way === "account"}
            onPick={() => setWay("account")}
            alone={!on.length && !cards.length}
            icon="bank"
            title="Bank transfer"
            sub="Your own number. Confirmed at once"
          />
        )}
        {on.length > 0 && (
          <Pick
            on={way === "online"}
            onPick={() => setWay("online")}
            alone={!cards.length && !account}
            icon="card"
            title={label[0].toUpperCase() + label.slice(1)}
            sub="Paystack. Confirmed at once"
          />
        )}
        {!recurring &&
          cards.map((c) => (
            <Pick
              key={c.signature}
              on={way === c.signature}
              onPick={() => setWay(c.signature)}
              icon="card"
              title={`${c.brand} ending ${c.last4}`}
              sub={`Your saved card, expires ${c.exp}`}
            />
          ))}
        {!recurring && manualBanks.length > 0 && (
          <Item
            icon="bank"
            title={`${account ? "Transfer" : "Bank transfer"} to ${manualBanks[0].bank.split(/[ ,]/)[0]}`}
            sub="We confirm it by hand"
            onClick={() => setBank(true)}
          />
        )}
      </Items>
      {(note || recurring) && (
        <p className="flex items-start gap-3 px-4 text-sm text-muted">
          <Icon name="info" size={18} className="mt-0.5 shrink-0" />
          {recurring
            ? `Your card will be charged ${naira(amountKobo)} every month. Paystack emails you a link to stop it at any time.`
            : note}
        </p>
      )}
      {way === "account" && (
        <p className="flex items-start gap-3 px-4 text-sm text-muted">
          <Icon name="info" size={18} className="mt-0.5 shrink-0" />
          To make your account number we give Paystack your name, email and phone number.
        </p>
      )}
      {(on.length > 0 || account) && (
        <StickyBar>
          <Button
            size="lg"
            className="flex-1"
            loading={busy}
            icon={way === "account" ? "bank" : "lock"}
            onClick={start}
          >
            {way === "account" ? "Show my account number" : `Pay ${naira(amountKobo)}`}
          </Button>
        </StickyBar>
      )}
      <Modal open={bank} onClose={() => setBank(false)} title="Pay into our bank account" size="sm">
        <div className="space-y-5">
          <Facts banks={manualBanks} amountKobo={amountKobo} />
          {reference && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Write this as the note</p>
                <p className="font-medium">{reference}</p>
              </div>
              <Copy value={reference} label="note" />
            </div>
          )}
          <p className="text-sm text-muted">Your payment shows here once our team sees it in the bank.</p>
        </div>
      </Modal>
    </div>
  );
}

/** One way to pay. With nothing else to choose between, it is a plain row with its tick. */
const Pick = ({ on, onPick, alone, ...row }) =>
  alone ? (
    <Item {...row}>
      <Check on />
    </Item>
  ) : (
    <Item {...row} onClick={onPick} pressed={on}>
      {on && <Check on />}
    </Item>
  );
