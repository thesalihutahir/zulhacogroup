"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Field, Textarea } from "@/components/ui/forms";
import { useToast, useDialogs } from "@/components/ui/feedback";

export default function TrackActions({ refCode, k, quoteId, proofWaiting, signIn = null, canConfirm = false }) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  async function act(action, extra = {}, ok = "Done.") {
    setBusy(true);
    try {
      const r = await post("/api/public/action", { ref: refCode, k, action, ...extra });
      toast.success(ok);
      setMsg("");
      // Accepting a quote raises the first bill: go straight to paying it.
      if (r?.payUrl) return router.push(r.payUrl);
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      {signIn && (quoteId || proofWaiting) && (
        <div className="flex flex-col gap-3 rounded-2xl bg-panel/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            Sign in to your account to{" "}
            {quoteId ? "accept or decline this quote" : "approve the proof or ask for changes"}. It keeps a record of
            what you agreed.
          </p>
          <Button href={signIn} size="sm">
            Sign in
          </Button>
        </div>
      )}
      {quoteId && !signIn && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            loading={busy}
            icon="check"
            onClick={() => act("accept_quote", { quoteId }, "Quote accepted. Taking you to payment…")}
          >
            Accept this quote
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () =>
              (await dialogs.confirm({
                title: "Decline this quote?",
                message: "You can still message us or ask for an updated quote.",
                confirmLabel: "Decline",
                danger: true,
              })) && act("reject_quote", { quoteId }, "Quote declined.")
            }
          >
            Decline
          </Button>
        </div>
      )}
      {proofWaiting && !signIn && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button loading={busy} icon="check" onClick={() => act("approve_proof", {}, "Proof approved.")}>
            Approve proof
          </Button>
          <Button
            variant="outline"
            disabled={busy || !msg.trim()}
            onClick={() => act("request_changes", { message: msg }, "Changes requested.")}
          >
            Request changes
          </Button>
        </div>
      )}
      {canConfirm && (
        <Button
          loading={busy}
          icon="check"
          onClick={async () =>
            (await dialogs.confirm({
              title: "Have you received your job?",
              message: "Confirm only once it is in your hands. This closes the job.",
              confirmLabel: "Yes, I have received it",
            })) && act("confirm_received", {}, "Thank you. Your job is closed.")
          }
        >
          I have received it
        </Button>
      )}
      {!canConfirm && (
        <>
          <Field label={proofWaiting ? "Message (describe changes here to request them)" : "Send us a message"}>
            {(p) => <Textarea {...p} rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} />}
          </Field>
          <Button
            size="sm"
            variant="soft"
            disabled={busy || !msg.trim()}
            onClick={() => act("message", { message: msg }, "Message sent.")}
          >
            Send message
          </Button>
        </>
      )}
    </div>
  );
}
