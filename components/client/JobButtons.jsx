"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { play } from "@/lib/sound";
import { naira } from "@/lib/format";
import { Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Item } from "@/components/ui/rows";
import { Field, Textarea } from "@/components/ui/forms";
import { Modal } from "@/components/ui/overlay";
import { useDialogs, useToast } from "@/components/ui/feedback";

/** Sends one customer action. Returns the answer, or null after saying what went wrong. */
function useSend(refCode) {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const send = async (action, extra = {}, sound = "success") => {
    setBusy(action);
    try {
      const r = await post("/api/public/action", { ref: refCode, action, ...extra });
      play(sound);
      return r;
    } catch (e) {
      play("error");
      toast.error(e.message);
      setBusy("");
      return null;
    }
  };
  return { busy, send, setBusy, toast };
}

/** "₦45,000 left to pay". Opens the bill to pay; when the balance has no bill yet, it is made first. */
export function PayRest({ refCode, href, ...row }) {
  const router = useRouter(),
    { busy, send } = useSend(refCode);
  if (href) return <Item icon="wallet" href={href} {...row} />;
  return (
    <Item
      icon="wallet"
      {...row}
      sub={busy ? "Opening…" : row.sub}
      onClick={async () => {
        if (busy) return;
        const r = await send("pay_balance", {}, "tap");
        if (r) router.push(r.payUrl);
      }}
    />
  );
}

/** "Got it delivered?": the customer closes the job once it is in their hands. */
export function GotIt({ refCode }) {
  const router = useRouter(),
    dialogs = useDialogs(),
    { busy, send, setBusy, toast } = useSend(refCode);
  return (
    <Item
      icon="truck"
      title="Got it delivered?"
      sub={busy ? "Saving…" : "Tap once it reaches you"}
      onClick={async () => {
        if (busy) return;
        const yes = await dialogs.confirm({
          title: "Do you have your job?",
          message: "Say yes only once it is in your hands. This finishes the job.",
          confirmLabel: "Yes, I have it",
        });
        if (!yes || !(await send("confirm_received"))) return;
        toast.success("Thank you. Your job is done.");
        setBusy("");
        router.refresh();
      }}
    />
  );
}

/** Under the proof: approve it, or say what to change. */
export function ProofButtons({ refCode, back }) {
  const router = useRouter(),
    dialogs = useDialogs(),
    { busy, send, toast } = useSend(refCode);
  const [asking, setAsking] = useState(false),
    [text, setText] = useState("");
  const leave = () => {
    router.push(back);
    router.refresh();
  };
  return (
    <>
      <StickyBar>
        <Button variant="outline" className="flex-1 !bg-card !px-3" disabled={!!busy} onClick={() => setAsking(true)}>
          Ask for a change
        </Button>
        <Button
          className="flex-1 !px-3"
          loading={busy === "approve_proof"}
          disabled={!!busy}
          onClick={async () => {
            const yes = await dialogs.confirm({
              title: "Approve this proof?",
              message: "We produce it exactly like this. Changes after this point may cost extra.",
              confirmLabel: "Approve",
            });
            if (!yes || !(await send("approve_proof"))) return;
            toast.success("Approved. We are starting on it.");
            leave();
          }}
        >
          Approve
        </Button>
      </StickyBar>
      <Modal open={asking} onClose={() => setAsking(false)} title="What should we change?" size="sm">
        <div className="soft-fields space-y-4">
          <Field label="Your change">
            {(p) => (
              <Textarea
                {...p}
                rows={4}
                value={text}
                maxLength={1000}
                placeholder="The phone number should end in 77"
                onChange={(e) => setText(e.target.value)}
              />
            )}
          </Field>
          <Button
            block
            loading={busy === "request_changes"}
            disabled={!!busy || text.trim().length < 3}
            onClick={async () => {
              if (!(await send("request_changes", { message: text }))) return;
              toast.success("Sent. We will show you a new proof.");
              leave();
            }}
          >
            Send
          </Button>
        </div>
      </Modal>
    </>
  );
}

/** Under the price: accept it (which opens the payment) or decline. */
export function QuoteButtons({ refCode, quoteId, total, back }) {
  const router = useRouter(),
    dialogs = useDialogs(),
    { busy, send, toast } = useSend(refCode);
  return (
    <StickyBar>
      <Button
        variant="outline"
        className="flex-1 !bg-card !px-3"
        disabled={!!busy}
        onClick={async () => {
          const yes = await dialogs.confirm({
            title: "Decline this price?",
            message: "You can still message us and ask for another price.",
            confirmLabel: "Decline",
            danger: true,
          });
          if (!yes || !(await send("reject_quote", { quoteId }, "tap"))) return;
          toast.success("Declined. Message us if you want to talk about it.");
          router.push(back);
          router.refresh();
        }}
      >
        Decline
      </Button>
      <Button
        className="flex-1 !px-3"
        loading={busy === "accept_quote"}
        disabled={!!busy}
        onClick={async () => {
          const yes = await dialogs.confirm({
            title: `Accept ${naira(total)}?`,
            message: "This places your order. The next screen is the payment that starts the work.",
            confirmLabel: "Accept",
          });
          const r = yes && (await send("accept_quote", { quoteId }));
          if (r) router.push(r.payUrl || back);
        }}
      >
        Accept
      </Button>
    </StickyBar>
  );
}

/** One line of text to our team. */
export function WriteToUs({ refCode }) {
  const router = useRouter(),
    { busy, send, setBusy } = useSend(refCode);
  const [text, setText] = useState("");
  return (
    <form
      className="soft-fields mt-3 rounded-card bg-card p-[18px] shadow-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim() || !(await send("message", { message: text }, "message"))) return;
        setText("");
        setBusy("");
        router.refresh();
      }}
    >
      <Field label="Your message">
        {(p) => <Textarea {...p} rows={3} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} />}
      </Field>
      <Button type="submit" block className="mt-3.5" loading={!!busy} disabled={!!busy || !text.trim()}>
        Send
      </Button>
    </form>
  );
}
