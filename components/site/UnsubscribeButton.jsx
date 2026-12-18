"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";

export default function UnsubscribeButton({ e, t }) {
  const toast = useToast(),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  if (done)
    return (
      <p className="flex items-center gap-2 text-success-fg">
        <Icon name="success" />
        You have been unsubscribed.
      </p>
    );
  return (
    <Button
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await post("/api/public/unsubscribe", { e, t });
          setDone(true);
        } catch (x) {
          toast.error(x.message);
        }
        setBusy(false);
      }}
    >
      Unsubscribe {e}
    </Button>
  );
}
