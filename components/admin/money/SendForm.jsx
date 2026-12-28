"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { guessSpend, spendLabel } from "@/lib/core/spend.js";
import PageHead from "@/components/shell/PageHead";
import { Button, Icon, Spinner } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Money } from "@/components/ui/rows";
import { Checkbox, Field, Select, TextInput } from "@/components/ui/forms";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import { num, show } from "@/components/admin/jobs/TakePayment";
import AmountInput from "./AmountInput";
import Approver from "./Approver";
import BillDrop from "./BillDrop";
import ProveBox from "./ProveBox";

const NEW = "new";
const digits = (v) => v.replace(/\D/g, "").slice(0, 10);

/** Send money in two screens: who and how much, then "Check and confirm". Nothing moves until a second person approves,
 *  or until the CEO or CFO proves it is them. */
export default function SendForm({ payees, banks, banksFailed, kinds, balance, again, email, children }) {
  const router = useRouter();
  const known = again && payees.find((p) => p.bankCode === again.bankCode && p.accountNumber === again.accountNumber);
  const [who, setWho] = useState(known?.id || (payees.length && !again ? "" : NEW)),
    [bank, setBank] = useState(again?.bankCode || ""),
    [acct, setAcct] = useState(again?.accountNumber || ""),
    [name, setName] = useState({ state: "none" }), // none | asking | ok { text } | bad { text }
    [amount, setAmount] = useState(again ? show(again.amount) : ""),
    [purpose, setPurpose] = useState(again?.purpose || ""),
    [picked, setPicked] = useState(again?.category || ""),
    [kindOpen, setKindOpen] = useState(false), // asked only when the words do not say it, or to change it
    [bill, setBill] = useState(null),
    [adding, setAdding] = useState(false),
    [review, setReview] = useState(null),
    [sure, setSure] = useState(false),
    [likely, setLikely] = useState([]), // banks this number may belong to: { code, name, holder? }
    [proving, setProving] = useState(false),
    [maybeSent, setMaybeSent] = useState(false), // no answer came back: a second try could pay twice
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const asked = useRef(""),
    chosen = useRef(!!again); // the person (or a saved account) has said which bank

  // As soon as the number is complete, the bank says whose account it is.
  useEffect(() => {
    const key = `${bank}-${acct}`;
    if (!bank || acct.length !== 10) {
      asked.current = "";
      setName({ state: "none" });
      return;
    }
    if (asked.current === key) return;
    asked.current = key;
    setName({ state: "asking" });
    post("/api/admin/transfers", { action: "name", accountNumber: acct, bankCode: bank }).then(
      (r) => asked.current === key && setName({ state: "ok", text: r.name }),
      (e) => asked.current === key && setName({ state: "bad", text: e.message })
    );
  }, [bank, acct]);

  // The number alone narrows down the bank. One sure answer is chosen; otherwise the likely ones are offered.
  useEffect(() => {
    setLikely([]);
    if (acct.length !== 10 || chosen.current) return;
    let here = true;
    post("/api/admin/transfers", { action: "banks", accountNumber: acct }).then(
      ({ banks: found }) => {
        if (!here || chosen.current) return;
        setLikely(found);
        if (found.length === 1 && found[0].holder) setBank(found[0].code);
      },
      () => {} // only a suggestion: the list still works
    );
    return () => {
      here = false;
    };
  }, [acct]);

  const choose = (id) => {
    chosen.current = id !== NEW;
    setWho(id);
    const p = payees.find((x) => x.id === id);
    setBank(p?.bankCode || "");
    setAcct(p?.accountNumber || "");
    if (p && !picked && !guessSpend(purpose)) setPicked(p.category);
  };
  const category = picked || guessSpend(purpose),
    kobo = num(amount),
    over = balance !== null && kobo > balance,
    options = banks.map((b) => ({ value: b.code, label: b.name }));
  const saved = payees.find((p) => p.bankCode === bank);
  if (bank && saved && !options.some((o) => o.value === bank)) options.push({ value: bank, label: saved.bankName });
  const details = {
    accountNumber: acct,
    bankCode: bank,
    bankName: options.find((o) => o.value === bank)?.label || "",
    amount: kobo,
    purpose: purpose.trim(),
    category,
  };
  const ready = name.state === "ok" && kobo >= 100 && purpose.trim().length > 2 && category && !adding;

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
    }
    setBusy(false);
  };
  const next = () =>
    run(async () => {
      setReview(await post("/api/admin/transfers", { action: "review", ...details }));
      setSure(false);
      window.scrollTo(0, 0);
    });
  const change = () => {
    setReview(null);
    setError("");
  };
  const ask = () =>
    run(async () => {
      const r = await post("/api/admin/transfers", { action: "prepare", ...details, bill, again: sure });
      play("success", { voice: "admin" });
      router.push(`/admin/money/transfer/${r.id}`);
    });
  const send = async (proof) => {
    try {
      const r = await post("/api/admin/transfers", { action: "send", ...details, bill, again: sure, ...proof });
      play("success", { voice: "admin" });
      router.push(`/admin/money/transfer/${r.id}`);
    } catch (e) {
      play("error", { voice: "admin" });
      if (!e.noAnswer) throw e;
      setMaybeSent(true);
      setProving(false);
    }
  };
  const problem = error && (
    <p role="alert" className="mt-3 rounded-card bg-danger-bg p-4 text-danger-fg">
      {error}
    </p>
  );

  if (review)
    return (
      <div>
        <PageHead title="Check and confirm" back={change} />
        <div className="max-w-2xl pb-20 sm:pb-0">
          <section className="mb-3 rounded-[28px] bg-band p-5 text-on-band">
            <p className="text-[13px] text-on-band/75">You are sending</p>
            <Money value={review.amount} className="mt-1.5 block text-[40px]" />
            <p className="mt-1.5 text-[13px] text-on-band/75">to {review.to.accountName}</p>
          </section>
          <Lines
            className="rounded-card bg-card p-[18px] shadow-sm"
            rows={[
              ["Account", review.account],
              ["For", review.purpose],
              [
                "Recorded as",
                <button
                  key="k"
                  type="button"
                  className="-my-3 inline-flex min-h-[44px] items-center gap-1.5 text-right"
                  aria-label={`Recorded as ${spendLabel(review.category)}. Change`}
                  onClick={() => {
                    setKindOpen(true);
                    change();
                  }}
                >
                  {spendLabel(review.category)}
                  <Icon name="edit" size={16} className="text-link" />
                </button>,
              ],
              ["Paystack fee", naira(review.fee)],
              ...(review.left === null ? [] : [["Left in Paystack after", naira(review.left)]]),
            ]}
          />
          {review.left !== null && review.left < 0 && (
            <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
              Paystack holds {naira(review.balance)} now.{" "}
              {review.alone
                ? "It can only be sent when there is enough."
                : "You can still ask, but it can only be sent when there is enough."}
            </p>
          )}
          {review.repeat ? (
            <div className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
              <p>
                This account was already asked to be paid {naira(review.amount)} {review.repeat.when} (
                {review.repeat.number}).
              </p>
              <Checkbox checked={sure} onChange={setSure} label="This is a different payment" className="mt-2" />
            </div>
          ) : (
            <Hint icon="shield" className="mt-4 px-2">
              This account has not been paid {naira(review.amount)} in the last 7 days, so this is not a repeat.
            </Hint>
          )}
          {!review.alone ? (
            <Approver
              names={review.approvers}
              note="No money leaves before that"
              nobody="Nobody else can approve a transfer yet."
            />
          ) : !review.ready ? (
            <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
              Paystack is not set up to send money yet, so this cannot be sent now.
            </p>
          ) : review.needsSecondStep ? (
            <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
              Before you can send money, turn on your second sign-in step.{" "}
              <a href="/admin/me#security" className="font-semibold underline">
                Turn it on
              </a>
            </p>
          ) : (
            <Hint icon="lock" className="mt-2 px-2">
              You will confirm with your password and your authenticator code. The other director is told.
            </Hint>
          )}
          {maybeSent && (
            <p role="alert" className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
              No answer came back, so the money may already be on its way. Do not send it again.{" "}
              <a href="/admin/finance/payments" className="font-semibold underline">
                See what happened
              </a>
            </p>
          )}
          {problem}
          <StickyBar>
            <Button variant="outline" className="hidden flex-1 lg:inline-flex" onClick={change}>
              Change something
            </Button>
            <Button
              className="flex-1"
              loading={busy}
              disabled={
                busy ||
                maybeSent ||
                (review.alone ? !review.ready || review.needsSecondStep : !review.approvers.length) ||
                (!!review.repeat && !sure)
              }
              onClick={review.alone ? () => setProving(true) : ask}
            >
              {review.alone ? "Send" : "Ask for approval"}
            </Button>
          </StickyBar>
          <ProveBox
            open={proving}
            title={`Send ${naira(review.amount)}?`}
            text={`To ${review.to.accountName}. It cannot be called back.`}
            email={email}
            onClose={() => setProving(false)}
            onDone={send}
          />
        </div>
      </div>
    );

  return (
    <div>
      <PageHead
        title="Send money"
        sub={balance === null ? "From Paystack" : `From Paystack, ${naira(balance)} available`}
        back="/admin/finance/payments"
      />
      {children}
      <div className="max-w-2xl pb-20 sm:pb-0">
        <div className="soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm">
          <Field
            label="Send to"
            hint={
              !payees.length
                ? ""
                : who === NEW
                  ? "It is saved for next time."
                  : who
                    ? "Saved supplier. Or enter a new account."
                    : ""
            }
          >
            {(f) => (
              <Select
                id={f.id}
                value={who}
                onChange={choose}
                ariaLabel="Send to"
                placeholder="Choose who"
                searchable={payees.length > 6}
                options={[
                  { value: NEW, label: "A new account", icon: "plus" },
                  ...payees.map((p) => ({
                    value: p.id,
                    label: p.name,
                    hint: `${p.bankName}, ${p.accountNumber}`,
                    icon: "building",
                  })),
                ]}
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bank" className="min-w-0">
              {(f) => (
                <Select
                  id={f.id}
                  value={bank}
                  onChange={(v) => {
                    chosen.current = true;
                    setBank(v);
                    setWho(NEW);
                  }}
                  ariaLabel="Bank"
                  placeholder="Choose"
                  searchable
                  options={options}
                />
              )}
            </Field>
            <Field label="Account number" className="min-w-0">
              {(f) => (
                <TextInput
                  {...f}
                  inputMode="numeric"
                  autoComplete="off"
                  className="tabular-nums"
                  value={acct.replace(/^(\d{4})(\d{0,3})(\d*)$/, (_, a, b, c) => [a, b, c].filter(Boolean).join(" "))}
                  onChange={(e) => {
                    // A bank we suggested, or a saved one, belonged to the number before it was changed.
                    if (who !== NEW || likely.some((b) => b.code === bank)) {
                      chosen.current = false;
                      setBank("");
                    }
                    setAcct(digits(e.target.value));
                    setWho(NEW);
                  }}
                />
              )}
            </Field>
          </div>
          <div aria-live="polite">
            {likely.length > 0 && !(name.state === "ok" && likely.length === 1) && (
              <div className="mb-3">
                <p className="mb-2 text-[13px] text-muted">
                  {likely.length > 1 ? "It may be one of these" : "It may be this bank"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {likely.map((b) => (
                    <button
                      key={b.code}
                      type="button"
                      aria-pressed={bank === b.code}
                      className={`min-h-[44px] rounded-2xl px-4 py-2 text-left text-sm font-semibold ${bank === b.code ? "bg-primary text-on-primary" : "bg-tint"}`}
                      onClick={() => {
                        setBank(b.code);
                        setWho(NEW);
                      }}
                    >
                      {b.name.replace(/ Digital Services Limited.*/, "")}
                      {b.holder && <span className="block text-[13px] font-normal">{b.holder}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {banksFailed && (
              <p className="text-sm text-danger-fg">
                Paystack did not send the list of banks. Open this page again in a minute.
              </p>
            )}
            {name.state === "asking" && (
              <p className="flex items-center gap-3 text-muted">
                <Spinner /> Asking the bank for the name
              </p>
            )}
            {name.state === "bad" && <p className="text-sm text-danger-fg">{name.text}</p>}
            {name.state === "ok" && (
              <p className="flex items-center gap-3">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-success-bg text-success-fg">
                  <Icon name="success" size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{name.text}</span>
                  <span className="block text-[13px] text-muted">Name confirmed by the bank</span>
                </span>
              </p>
            )}
          </div>
        </div>
        <div className="soft-fields mt-3 space-y-4 rounded-card bg-card p-[18px] shadow-sm">
          <Field label="Amount" hint={over ? `Paystack holds ${naira(balance)} now` : ""}>
            {(f) => <AmountInput {...f} value={amount} onChange={setAmount} />}
          </Field>
          <Field label="What is it for?">
            {(f) => <TextInput {...f} value={purpose} maxLength={200} onChange={(e) => setPurpose(e.target.value)} />}
          </Field>
          {(kindOpen || (purpose.trim().length > 2 && !category)) && (
            <Field label="Record it as" hint={!picked && category ? "Chosen from what you typed" : ""}>
              {(f) => (
                <Select
                  id={f.id}
                  value={category}
                  onChange={(v) => {
                    setPicked(v);
                    setKindOpen(true);
                  }}
                  ariaLabel="Record it as"
                  placeholder="Choose the kind of spending"
                  options={kinds}
                />
              )}
            </Field>
          )}
          <BillDrop value={bill} onChange={setBill} onBusy={setAdding} />
        </div>
        {problem}
        <StickyBar>
          <Button className="flex-1" loading={busy} disabled={busy || !ready} onClick={next}>
            Review
          </Button>
        </StickyBar>
      </div>
    </div>
  );
}
