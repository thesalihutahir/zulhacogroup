"use client";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { useAct } from "./useAct";

/** Approve one quote from the Approvals list. The server decides whether this approval completes it. */
export default function ApproveQuote({ id, completes }) {
  const { busy, run } = useAct();
  return (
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
  );
}
