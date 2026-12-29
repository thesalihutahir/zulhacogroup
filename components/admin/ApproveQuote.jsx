"use client";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "./useAct";

/** Approve or turn down one quote on the Price cuts page. The server decides whether this approval completes it. */
export default function ApproveQuote({ id, quoteRef, completes }) {
  const { busy, run } = useAct();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        icon="check"
        disabled={busy}
        onClick={() =>
          run(
            () => post("/api/admin/quotes", { action: "approve_send", quoteId: id }),
            completes ? "Quote approved and sent." : "Approval recorded."
          )
        }
      >
        {completes ? "Approve and send" : "Approve"}
      </Button>
      <DeclinePrice id={id} quoteRef={quoteRef} />
    </div>
  );
}

/** Says no to a price cut, with the reason: the quote goes back to whoever wrote it. */
export function DeclinePrice({ id, quoteRef }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  return (
    <Button
      size="sm"
      variant="soft"
      disabled={busy}
      onClick={async () => {
        const reason = await dialogs.prompt({
          title: `Why not this price for ${quoteRef}?`,
          message: "The person who wrote the quote sees your reason and can change the price.",
          confirmLabel: "Don’t approve",
          cancelLabel: "Go back",
        });
        if (reason === null || reason === undefined) return;
        run(() => post("/api/admin/quotes", { action: "decline_price", quoteId: id, reason }), "Sent back.");
      }}
    >
      Don’t approve
    </Button>
  );
}
