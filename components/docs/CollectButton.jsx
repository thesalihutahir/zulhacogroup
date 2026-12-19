"use client";
import { useState } from "react";
import { Button } from "@/components/ui/core";
import { post } from "@/lib/api-client";

/** Staff confirm a pickup after scanning the client's collection code. */
export default function CollectButton({ id }) {
  const [state, setState] = useState("idle");
  const go = async () => {
    setState("busy");
    try {
      await post(`/api/admin/orders/${id}`, {
        action: "status",
        status: "delivered",
        note: "Collected. Confirmed by scanning the client's collection code.",
      });
      setState("done");
    } catch {
      setState("error");
    }
  };
  if (state === "done") return <p className="rounded-card bg-success-bg p-4 text-success-fg">Marked as collected.</p>;
  return (
    <div className="space-y-2">
      <Button onClick={go} disabled={state === "busy"} className="w-full" icon="check">
        {state === "busy" ? "Saving…" : "Mark as collected"}
      </Button>
      {state === "error" && <p className="text-sm text-danger-fg">That didn't save. Try again.</p>}
    </div>
  );
}
