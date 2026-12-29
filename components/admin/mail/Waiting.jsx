"use client";
import { useEffect, useState } from "react";
import { post } from "@/lib/api-client";
import { useRouter } from "@/lib/navigation";
import { Button, Icon } from "@/components/ui/core";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { Design } from "./Message";

/** An email that waits for its time: how it looks, and stopping it. `draft`: lib/mail-send.js's loadDraft. */
export default function Waiting({ draft, home }) {
  const [look, setLook] = useState(null),
    [busy, setBusy] = useState(false),
    router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  useEffect(() => {
    post("/api/admin/mail", { action: "preview", draft: draft.id })
      .then(setLook)
      .catch(() => {});
  }, [draft.id]);
  const run = async (action, then) => {
    setBusy(true);
    try {
      await post("/api/admin/mail", { action, draft: draft.id });
      then();
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  };
  const drop = async () => {
    if (
      await dialogs.confirm({
        title: "Delete this email?",
        message: "It will not be sent.",
        confirmLabel: "Delete",
        danger: true,
      })
    )
      run("drop", () => router.push(home));
  };
  return (
    <section aria-label="Send later" className="space-y-4 rounded-card bg-card p-5 shadow-sm">
      <p className="flex items-center gap-3 rounded-[16px] bg-info-bg px-4 py-3 text-[14px] text-info-fg">
        <Icon name="later" size={20} />
        <b className="font-semibold">It will be sent {draft.sendWhen}</b>
      </p>
      <p className="px-1 text-[15px] leading-snug">
        <b className="block break-words font-semibold">{draft.subject || look?.subject}</b>
        <span className="break-words text-muted">To {[draft.to, draft.cc, draft.bcc].filter(Boolean).join(", ")}</span>
      </p>
      {look && (
        <Design
          doc={look.head + look.html}
          className="block w-full overflow-hidden rounded-[18px] border border-line bg-white"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button icon="edit" size="sm" disabled={busy} onClick={() => run("stop", () => {})}>
          Stop and change it
        </Button>
        <Button icon="trash" size="sm" variant="soft" disabled={busy} onClick={drop}>
          Delete
        </Button>
      </div>
    </section>
  );
}
