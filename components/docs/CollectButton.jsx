"use client";
import { useState } from "react";
import { Button } from "@/components/ui/core";
import { post } from "@/lib/api-client";

/** Staff confirm a pickup after scanning the client's collection code: the job closes at once. */
export default function CollectButton({ id, code, receipt = null }) {
  const [state, setState] = useState("idle");
  const go = async () => {
    setState("busy");
    try {
      await post(`/api/admin/orders/${id}`, { action: "close", how: "scan", code, receipt });
      setState("done");
    } catch {
      setState("error");
    }
  };
  if (state === "done")
    return <p className="rounded-card bg-success-bg p-4 text-success-fg">Handed over. The job is closed.</p>;
  return (
    <div className="space-y-2">
      <Button onClick={go} disabled={state === "busy"} className="w-full" icon="check">
        {state === "busy" ? "Saving…" : "Hand over and close"}
      </Button>
      {state === "error" && <p className="text-sm text-danger-fg">That didn't save. Try again.</p>}
    </div>
  );
}
