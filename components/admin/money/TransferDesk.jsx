"use client";
import { useEffect, useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { Badge, Button, Icon } from "@/components/ui/core";
import PaperButtons from "@/components/docs/PaperButtons";
import { StickyBar } from "@/components/ui/app";
import { Money } from "@/components/ui/rows";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { Hint, Lines } from "@/components/admin/jobs/parts";
import CodeBox from "./CodeBox";
import ProveBox from "./ProveBox";

const DOT = {
  done: "bg-primary",
  now: "bg-primary ring-4 ring-primary/20",
  next: "bg-line",
  bad: "bg-danger-solid",
};
/** What has happened so far, from top to bottom. */
const Steps = ({ steps }) => (
  <ol className="rounded-card bg-card p-[18px] shadow-sm">
    {steps.map((s, i) => (
      <li
        key={s.title}
        className="relative flex gap-4 pb-5 last:pb-0"
        aria-current={s.state === "now" ? "step" : undefined}
      >
        {i < steps.length - 1 && (
          <span
            aria-hidden
            className={`absolute -bottom-1.5 left-[6px] top-3 w-0.5 ${["now", "next"].includes(s.state) ? "bg-line" : "bg-primary"}`}
          />
        )}
        <span aria-hidden className={`relative mt-1 h-3.5 w-3.5 shrink-0 rounded-full ${DOT[s.state]}`} />
        <span className="min-w-0">
          <span className={`block font-semibold ${s.state === "next" ? "text-muted" : ""}`}>{s.title}</span>
          {s.sub && <span className="block text-[13px] text-muted">{s.sub}</span>}
        </span>
      </li>
    ))}
  </ol>
);

export default function TransferDesk({ t }) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const [busy, setBusy] = useState(""),
    [asking, setAsking] = useState(""), // "approve" | "finish"
    [code, setCode] = useState(""),
    [error, setError] = useState("");
  const moving = ["sending", "pending"].includes(t.status);
  // While it is on its way the page asks again by itself, more slowly as time passes.
  useEffect(() => {
    if (!moving) return;
    let n = 0,
      timer;
    const again = () => {
      timer = setTimeout(
        () => {
          if (document.visibilityState === "visible") router.refresh();
          if (++n < 20) again();
        },
        n < 6 ? 22000 : 60000
      );
    };
    again();
    return () => clearTimeout(timer);
  }, [moving, router]);

  const act = async (action, extra = {}) => {
    setBusy(action);
    setError("");
    try {
      const r = await post("/api/admin/transfers", { action, id: t.id, ...extra });
      play("success", { voice: "admin" });
      toast.success(r.message);
      setAsking("");
      setCode("");
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      if (asking) setError(e.message);
      else toast.error(e.message);
      if (!["bad_code", "no_mfa"].includes(e.code)) router.refresh();
    }
    setBusy("");
  };
  const sendOwn = async (proof) => {
    try {
      const r = await post("/api/admin/transfers", { action: "approve", id: t.id, ...proof });
      play("success", { voice: "admin" });
      toast.success(r.message);
      setAsking("");
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      throw e;
    }
  };
  const refuse = async () => {
    const note = await dialogs.prompt({
      title: "Refuse this transfer?",
      label: `Why? ${t.preparedBy} will see it`,
      confirmLabel: "Refuse",
    });
    if (note !== null && note !== undefined) act("decline", { note });
  };
  const withdraw = async () => {
    if (
      await dialogs.confirm({
        title: "Withdraw this transfer?",
        message: "Nothing has been sent.",
        confirmLabel: "Withdraw",
      })
    )
      act("decline");
  };
  const bill = t.bill && (
    <a key="b" href={`/api/files/${t.bill.id}`} className="break-all underline">
      {t.bill.name}
    </a>
  );
  const lines = [...t.lines.slice(0, 2), ...(bill ? [["Bill", bill]] : []), ...t.lines.slice(2)];

  // The person deciding sees what they decide on; the rest is on the page afterwards.
  const deciding = lines.filter(([k]) => !["Recorded as", "Paystack fee"].includes(k));

  if (t.canApprove)
    return (
      <div className="max-w-2xl pb-20 sm:pb-0">
        <section className="mb-3 rounded-[28px] bg-band p-5 text-on-band">
          <p className="text-[13px] text-on-band/75">{t.alone ? "You are sending" : `${t.preparedBy} wants to send`}</p>
          <Money value={t.amount} className="mt-1.5 block text-[40px]" />
          <p className="mt-1.5 text-[13px] text-on-band/75">to {t.to.accountName}</p>
        </section>
        <Lines
          className="rounded-card bg-card p-[18px] shadow-sm"
          rows={[
            deciding[0],
            [
              "Name check",
              <Badge key="n" tone="success" dot>
                Confirmed by the bank
              </Badge>,
            ],
            ...deciding.slice(1),
          ]}
        />
        {t.repeat && (
          <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
            This account was already asked to be paid {naira(t.amount)} {t.repeat.when} ({t.repeat.number}). Make sure
            this is a different payment.
          </p>
        )}
        {!t.ready && t.completes ? (
          <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
            Paystack is not set up to send money yet, so this cannot be sent now.
          </p>
        ) : t.needsSecondStep ? (
          <p className="mt-3 rounded-card bg-warning-bg p-4 text-warning-fg">
            Before you can approve money, turn on your second sign-in step.{" "}
            <a href="/admin/me#security" className="font-semibold underline">
              Turn it on
            </a>
          </p>
        ) : (
          <Hint icon="lock" className="mt-4 px-2">
            {t.alone
              ? "You will confirm with your password. The other director is told."
              : t.completes
                ? "You will confirm with your second sign-in step. The same transfer cannot be sent twice."
                : "This is above the limit for one person, so the other director must approve it too."}
          </Hint>
        )}
        <StickyBar>
          <Button
            variant="outline"
            className="flex-1"
            disabled={!!busy}
            loading={busy === "decline"}
            onClick={t.alone ? withdraw : refuse}
          >
            {t.alone ? "Withdraw" : "Refuse"}
          </Button>
          <Button
            className="flex-[1.25] whitespace-nowrap !px-3"
            disabled={!!busy || t.needsSecondStep || (!t.ready && t.completes)}
            onClick={() => setAsking("approve")}
          >
            {t.alone ? "Send" : t.completes ? "Approve and send" : "Approve"}
          </Button>
        </StickyBar>
        <ProveBox
          open={t.alone && asking === "approve"}
          title={`Send ${naira(t.amount)}?`}
          text={`To ${t.to.accountName}. It cannot be called back.`}
          email={t.email}
          onClose={() => setAsking("")}
          onDone={sendOwn}
        />
        <CodeBox
          open={!t.alone && asking === "approve"}
          title={t.completes ? `Send ${naira(t.amount)}?` : "Approve this transfer?"}
          text={`To ${t.to.accountName}. ${t.completes ? "It cannot be called back." : ""}`}
          label="Code from your authenticator app"
          action={t.completes ? "Approve and send" : "Approve"}
          {...{ code, setCode, error, busy: !!busy }}
          onClose={() => (setAsking(""), setError(""))}
          onDone={() => act("approve", { code })}
        />
      </div>
    );

  return (
    <div className="max-w-2xl space-y-3">
      <Steps steps={t.steps} />
      <div className="rounded-card bg-card p-[18px] shadow-sm">
        <Lines
          rows={[
            ["Reference", t.reference],
            [
              "Status",
              <Badge key="s" tone={t.tone} dot>
                {t.statusText}
              </Badge>,
            ],
            ...(t.canCheck ? [["Last checked", t.checked]] : []),
          ]}
        />
        {(t.canCheck || t.canWithdraw || t.canAgain || t.status === "otp") && (
          <div className="mt-5 space-y-2">
            {t.status === "otp" && (
              <Button block disabled={!!busy} onClick={() => setAsking("finish")}>
                Type the code
              </Button>
            )}
            {t.canCheck && (
              <Button
                block
                variant="outline"
                icon="refresh"
                disabled={!!busy}
                loading={busy === "check"}
                onClick={() => act("check")}
              >
                Check again
              </Button>
            )}
            {t.canWithdraw && (
              <Button block variant="outline" disabled={!!busy} loading={busy === "decline"} onClick={withdraw}>
                Withdraw
              </Button>
            )}
            {t.canAgain && (
              <Button block variant="outline" href={`/admin/money/send?again=${t.id}`}>
                Prepare it again
              </Button>
            )}
          </div>
        )}
      </div>
      {t.error && !t.steps.some((s) => s.sub === t.error) && (
        <p className="rounded-card bg-warning-bg p-4 text-warning-fg">{t.error}</p>
      )}
      <Hint className="px-2">
        {t.status === "awaiting_approval"
          ? "No money leaves until a second person approves it."
          : t.status === "otp"
            ? "Turn off “Confirm transfers before sending” in Paystack’s Preferences, and it will not ask again."
            : t.status === "sending"
              ? "Paystack may still have received it. Do not send it again: we keep asking until we know."
              : "If it fails, the money stays in Paystack. If the bank sends it back later, our books show both entries."}
      </Hint>
      <Lines className="rounded-card bg-card p-[18px] shadow-sm" rows={lines} />
      {t.slip && <PaperButtons href={t.slip} printLabel="Print payment slip" />}
      <CodeBox
        open={asking === "finish"}
        title="Finish this transfer"
        text="Paystack sent a code to the company phone or email."
        label="Code from Paystack"
        action="Send it"
        {...{ code, setCode, error, busy: !!busy }}
        onClose={() => (setAsking(""), setError(""))}
        onDone={() => act("finish", { otp: code })}
      />
    </div>
  );
}
