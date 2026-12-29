"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput, Textarea } from "@/components/ui/forms";
import { StaffUpload } from "./forms";
import { useAct } from "./useAct";
import { naira, waLink } from "@/lib/format";

const card = "space-y-3.5 rounded-card bg-card p-[18px] shadow-sm lg:p-6";
const Note = ({ icon = "info", tone = "", children }) => (
  <p className={`flex items-start gap-2 rounded-row p-3 text-sm ${tone || "bg-panel text-muted"}`}>
    <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
    <span>{children}</span>
  </p>
);

/**
 * What to do now on a job: one clear action for the step it is on. Steps that need nobody (payment arriving,
 * the client approving) only say what the job is waiting for.
 */
export default function JobNow({ requestId, step, order, owed, proof, client, can, invoice, quote = null }) {
  const { busy, run, router } = useAct();
  const [code, setCode] = useState("");
  const act = (body, msg) => run(() => post(`/api/admin/orders/${order.id}`, body), msg);

  // Before a price is sent the quote card below is the action. Once it is sent, the customer's answer is.
  if (step === "request" || step === "quote") {
    if (!quote) return null;
    return (
      <div className={card}>
        <div>
          <h3 className="!text-lg">Waiting for the customer’s answer</h3>
          <p className="mt-1 text-muted">
            The price is {naira(quote.total)}. They can accept it on their link or in their account, or tell you here.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {can.quote && (
            <Button
              icon={can.pay ? "wallet" : "check"}
              disabled={busy}
              onClick={async () => {
                const r = await run(
                  () =>
                    post("/api/admin/quotes", {
                      action: "mark_accepted",
                      quoteId: quote.id,
                      note: "Agreed with staff.",
                    }),
                  "Price agreed."
                );
                if (r && can.pay) router.push(`/admin/jobs/${requestId}?pay=1`);
              }}
            >
              {can.pay ? "They agreed: take payment" : "They agreed"}
            </Button>
          )}
          {quote.link && (
            <Button
              variant="outline"
              icon="whatsapp"
              href={waLink(
                quote.phone,
                `Hello ${quote.name}, your price from Zulhaco for ${quote.what} is ${naira(quote.total)}. See it here: ${quote.link}`
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              Send on WhatsApp
            </Button>
          )}
        </div>
      </div>
    );
  }
  if (step === "payment")
    return (
      <div className={card}>
        <h3 className="!text-lg">Waiting for payment</h3>
        <Note icon="wallet">
          {invoice
            ? `The customer has invoice ${invoice.number} for ${naira(invoice.total)}. A card or online transfer moves the job to Design by itself.`
            : "The customer has agreed. A payment moves the job to Design by itself."}
        </Note>
      </div>
    );
  if (step === "design")
    return <DesignStep {...{ requestId, order, proof, client, canProduce: can.produce, busy, act }} />;
  if (step === "production")
    return (
      <div className={card}>
        <h3 className="!text-lg">In production</h3>
        <Note>
          When the job is finished and checked, press Ready. The client gets their collection code at once
          {owed > 0 ? `, with a bill for the balance of ${naira(owed)}` : ""}.
        </Note>
        {can.produce && (
          <Button
            icon="check"
            disabled={busy}
            onClick={() => act({ action: "ready" }, "Marked ready. The client has been told.")}
          >
            Ready
          </Button>
        )}
      </div>
    );
  if (step === "ready")
    return (
      <div className={card}>
        <h3 className="!text-lg">Hand over</h3>
        {owed > 0 && (
          <Note icon="alert" tone="bg-warning-bg text-warning-fg">
            {naira(owed)} is still owed. Collect it before handing over. If it is not paid, the job still closes and the
            amount is recorded as owed for Finance.
          </Note>
        )}
        {can.handover && (
          <div className="soft-fields space-y-4">
            <Field
              label="The customer’s collection code"
              hint="The 8 letters and numbers on the receipt or in their account"
            >
              {(p) => (
                <TextInput
                  {...p}
                  autoCapitalize="characters"
                  value={code}
                  placeholder="K7M4 PX2R"
                  onChange={(e) => setCode(e.target.value)}
                />
              )}
            </Field>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                icon="check"
                disabled={busy || code.replace(/\s/g, "").length < 8}
                onClick={() => act({ action: "close", code }, "Handed over. The job is closed.")}
              >
                Hand over and close
              </Button>
              <Button href="/admin/scan" variant="outline" icon="qr">
                Scan
              </Button>
              <Button href={`/admin/scan?job=${requestId}`} variant="ghost">
                No code
              </Button>
            </div>
          </div>
        )}
        <Note>Delivered outside Kaduna? The client confirms it in their account and the job closes by itself.</Note>
      </div>
    );
  if (step === "done")
    return (
      <div className={card}>
        <h3 className="!text-lg">Done</h3>
        {order?.debt ? (
          <Note icon="alert" tone="bg-warning-bg text-warning-fg">
            Closed with {naira(owed)} still owed. It is listed under Money, Invoices, Owed after handover.
          </Note>
        ) : (
          <Note icon="check" tone="bg-success-bg text-success-fg">
            This job is closed{order?.closedHow === "client" ? ". The client confirmed they received it." : "."}
          </Note>
        )}
      </div>
    );
  return null;
}

/** The proof as a picture (approved 27 Dec 2026): what was sent, when, and the button to send a new one. */
function DesignStep({ requestId, order, proof, client, canProduce, busy, act }) {
  const [adding, setAdding] = useState(false),
    [note, setNote] = useState("");
  const waiting = order.status === "proof_sent",
    n = proof.count;
  return (
    <div className="rounded-card bg-card p-[18px] shadow-sm lg:p-6">
      <div className="flex items-center gap-4 lg:items-start lg:gap-6">
        {n > 0 && <ProofPicture proof={proof} />}
        <div className="min-w-0 flex-1">
          <h3 className="!text-[15px] !leading-snug lg:!text-[19px]">
            {waiting ? `Proof ${n} is with ${client}` : n ? `Proof ${n} is not sent yet` : "Design and proof"}
          </h3>
          <p className="mb-3.5 mt-1.5 text-[13px] leading-[1.45] text-muted lg:mb-5">
            {waiting
              ? `${proof.sent ? `Sent ${proof.sent}. ` : ""}Printing can start once ${client} approves it.`
              : n
                ? `Send it so ${client} can approve it.`
                : `Add the proof as a picture or PDF. ${client} approves it before printing starts.`}
          </p>
          {canProduce && !adding && (
            <Button
              variant={waiting ? "outline" : "primary"}
              className="!min-h-[44px] !px-5 text-sm"
              onClick={() => setAdding(true)}
            >
              {waiting ? "Send new proof" : n ? "Send proof" : "Add the proof"}
            </Button>
          )}
          {proof.reply && (
            <div className="mt-5 hidden lg:block">
              <p className="text-[13px] text-muted">
                {client}, {proof.reply.when}
              </p>
              <p className="mt-1 leading-normal">{proof.reply.text}</p>
            </div>
          )}
        </div>
      </div>
      {canProduce && adding && (
        <div className="soft-fields mt-4 space-y-3.5">
          <StaffUpload requestId={requestId} mode="proof" />
          <Field label={`Message to ${client}, if needed`}>
            {(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <Button
            block
            icon="mail"
            disabled={busy || !n}
            onClick={async () => {
              if (await act({ action: "send_proof", note }, `Proof sent to ${client}.`)) {
                setNote("");
                setAdding(false);
              }
            }}
          >
            Send proof to {client}
          </Button>
        </div>
      )}
      {canProduce && !waiting && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-3 !min-h-[44px]"
          disabled={busy}
          onClick={() => act({ action: "start_production", note: "No proof needed." }, "Moved to production.")}
        >
          No proof needed, start printing
        </Button>
      )}
    </div>
  );
}
function ProofPicture({ proof }) {
  const [broken, setBroken] = useState(false);
  const box =
    "grid aspect-[4/5] w-[104px] shrink-0 place-items-center overflow-hidden rounded-[18px] bg-tint text-muted ring-1 ring-inset ring-line lg:w-[270px]";
  if (!proof.picture || broken)
    return (
      <a
        href={proof.file ? `/api/files/${proof.file}` : undefined}
        aria-label={proof.file ? "Download the proof" : undefined}
        className={box}
      >
        <span className="grid justify-items-center gap-1.5 px-2 text-center text-[12px]">
          <Icon name="file" size={28} />
          {proof.file ? "Open the file" : "Being checked"}
        </span>
      </a>
    );
  return (
    <a
      href={`/api/files/${proof.file}?view=1`}
      target="_blank"
      rel="noopener"
      className={box}
      aria-label="See the proof"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- private file, streamed only to signed-in staff */}
      <img
        src={`/api/files/${proof.file}?view=1`}
        alt="The latest proof"
        onError={() => setBroken(true)}
        className="h-full w-full object-cover"
      />
    </a>
  );
}
