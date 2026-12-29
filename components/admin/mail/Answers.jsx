"use client";
import { useEffect, useState } from "react";
import { post } from "@/lib/api-client";
import { Button, IconButton, Skeleton } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import { useDialogs, useToast } from "@/components/ui/feedback";

/** Ready answers: short texts everyone who answers email can use. `current()`: what is written now, to keep as one. */
export default function Answers({ open, onClose, onPick, current }) {
  const [list, setList] = useState(null),
    toast = useToast(),
    dialogs = useDialogs();
  const load = () =>
    fetch("/api/admin/mail?answers=1")
      .then((r) => r.json())
      .then((j) => setList(j.answers || []))
      .catch(() => setList([]));
  useEffect(() => {
    if (open) load();
  }, [open]);
  const run = async (body) => {
    try {
      await post("/api/admin/mail", body);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const keep = async () => {
    const title = await dialogs.prompt({ title: "Keep as a ready answer", label: "Short name", confirmLabel: "Keep" });
    if (title) await run({ action: "saveAnswer", title, html: current() });
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ready answers"
      footer={
        current && (
          <Button size="sm" variant="soft" icon="plus" onClick={keep}>
            Keep what I wrote
          </Button>
        )
      }
    >
      {!list ? (
        <Skeleton className="h-24 w-full" />
      ) : list.length ? (
        <ul className="-mx-3 grid gap-0.5">
          {list.map((a) => (
            <li key={a.id} className="flex items-center gap-1 rounded-row hover:bg-tint">
              <button type="button" onClick={() => onPick(a)} className="min-w-0 flex-1 px-3 py-2.5 text-left">
                <b className="block truncate text-[15px] font-semibold">{a.title}</b>
                <span className="block truncate text-[13px] text-muted">{a.text}</span>
              </button>
              <IconButton
                icon="trash"
                label={`Delete ${a.title}`}
                className="text-muted"
                onClick={async () => {
                  if (
                    await dialogs.confirm({
                      title: `Delete “${a.title}”?`,
                      message: "It goes for everyone.",
                      confirmLabel: "Delete",
                      danger: true,
                    })
                  )
                    run({ action: "dropAnswer", id: a.id });
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="pb-2 text-[15px] text-muted">
          None yet. Write an answer you give often, then keep it here for everyone.
        </p>
      )}
    </Modal>
  );
}
