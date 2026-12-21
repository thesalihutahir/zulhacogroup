"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Textarea } from "@/components/ui/forms";
import { useAct } from "./useAct";

/** Write to the client (email and phone notification), or leave a note only staff see. */
export default function ChatBox({ requestId }) {
  const { busy, run } = useAct();
  const [body, setBody] = useState("");
  const call = async (action, msg) => {
    if (await run(() => post(`/api/admin/requests/${requestId}`, { action, body }), msg)) setBody("");
  };
  return (
    <div className="space-y-2">
      <Textarea
        aria-label="Message"
        rows={3}
        value={body}
        placeholder="Write to the client, or leave a note for the team…"
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          size="sm"
          icon="mail"
          disabled={busy || !body.trim()}
          onClick={() => call("message", "Sent to the client.")}
        >
          Send to client
        </Button>
        <Button size="sm" variant="outline" disabled={busy || !body.trim()} onClick={() => call("note", "Note saved.")}>
          Team note only
        </Button>
      </div>
    </div>
  );
}
