"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { Button, Icon } from "@/components/ui/core";
import { Field, TextInput, Textarea } from "@/components/ui/forms";
import { StaffUpload } from "./forms";
import { useAct } from "./useAct";

const card = "space-y-4 rounded-card bg-card p-5 shadow-sm";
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
export default function JobNow({ requestId, step, order, owed, proofs, can, invoice }) {
  const { busy, run } = useAct();
  const [note, setNote] = useState(""),
    [code, setCode] = useState("");
  const act = (body, msg) => run(() => post(`/api/admin/orders/${order.id}`, body), msg);

  if (step === "quote") return null; // the quote card below is the action
  if (step === "payment")
    return (
      <div className={card}>
        <h3 className="!text-lg">Waiting for payment</h3>
        <Note icon="wallet">
          {invoice
            ? `The client has invoice ${invoice.number} for ${naira(invoice.total)}. A card or online transfer moves the job to Design by itself.`
            : "The client has accepted. A payment moves the job to Design by itself."}
        </Note>
        {can.pay && <Note>Paid in cash or to the bank directly? Record it under Money, and the job moves on.</Note>}
      </div>
    );
  if (step === "design") {
    const waiting = order.status === "proof_sent";
    return (
      <div className={card}>
        <h3 className="!text-lg">{waiting ? "Waiting for the client to approve the proof" : "Design and proof"}</h3>
        {waiting ? (
          <Note icon="clock">
            The client is looking at the proof. When they approve it, the job moves to production by itself. If they ask
            for changes, you will see them in the Chat and the job comes back here.
          </Note>
        ) : (
          <Note>
            Upload the proof, then press Send proof. The client approves it in their account, as many rounds as needed.
          </Note>
        )}
        {can.produce && (
          <>
            <StaffUpload requestId={requestId} mode="proof" />
            {proofs > 0 && <p className="text-sm text-muted">{proofs} proof file(s) shared with the client so far.</p>}
            <Field label="Message to the client (optional)">
              {(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
            </Field>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                icon="mail"
                disabled={busy || !proofs}
                onClick={async () => {
                  if (await act({ action: "send_proof", note }, "Proof sent to the client.")) setNote("");
                }}
              >
                {waiting ? "Send the new proof" : "Send proof"}
              </Button>
              {!waiting && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => act({ action: "start_production", note: "No proof needed." }, "Moved to production.")}
                >
                  No proof needed: start production
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    );
  }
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
        {can.produce && (
          <>
            <Field label="The client's collection code" hint="The 8 letters and numbers under their QR code">
              {(p) => (
                <TextInput
                  {...p}
                  autoCapitalize="characters"
                  value={code}
                  placeholder="AB12CD34"
                  onChange={(e) => setCode(e.target.value)}
                />
              )}
            </Field>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                icon="check"
                disabled={busy || code.trim().length < 8}
                onClick={() => act({ action: "close", code }, "Handed over. The job is closed.")}
              >
                Hand over and close
              </Button>
              <Button href="/admin/scan" variant="outline" icon="qr">
                Scan instead
              </Button>
            </div>
          </>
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
