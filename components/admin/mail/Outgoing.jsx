"use client";
import { useEffect, useState } from "react";
import { post } from "@/lib/api-client";
import { useRouter } from "@/lib/navigation";
import { useToast } from "@/components/ui/feedback";
import { heardHere } from "@/components/live/LiveUpdates";

// Emails that go out in a few seconds and can still be stopped. Kept outside the pages, so moving around the admin does
// not lose them. If the browser closes first they are sent at once; the five-minute job catches any that were missed.
let waiting = [];
const heard = new Set();
const set = (next) => {
  waiting = next;
  heard.forEach((f) => f(next));
};
/** { draft, to, thread, box, at }: `at`, when it leaves. */
export const sendSoon = (e) => set([...waiting.filter((x) => x.draft !== e.draft), e]);
const without = (draft) => set(waiting.filter((x) => x.draft !== draft));

/** The bar at the bottom of the screen: "Sending to Amina in 8 seconds. Undo". */
export default function Outgoing() {
  const [list, setList] = useState(waiting),
    [now, setNow] = useState(() => Date.now()),
    router = useRouter(),
    toast = useToast(),
    e = list[0];
  useEffect(() => {
    heard.add(setList);
    const leave = () => {
      for (const x of waiting)
        fetch("/api/admin/mail", {
          method: "POST",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "sendNow", draft: x.draft }),
        }).catch(() => {});
      waiting = [];
    };
    window.addEventListener("pagehide", leave);
    return () => {
      heard.delete(setList);
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  useEffect(() => {
    if (!e) return;
    setNow(Date.now());
    const t = setInterval(() => {
      setNow(Date.now());
      for (const x of waiting.filter((y) => y.at <= Date.now())) {
        without(x.draft);
        post("/api/admin/mail", { action: "sendNow", draft: x.draft })
          .then((r) => {
            toast.success(r.kept === false ? "Sent, but we could not keep a copy here." : "Sent.");
            heardHere(["mailboxes"]);
            router.refresh();
          })
          .catch((err) =>
            toast.error(err.noAnswer ? "The connection dropped. Look under Sent before trying again." : err.message, {
              title: `Not sent to ${x.to}`,
            })
          );
      }
    }, 500);
    return () => clearInterval(t);
  }, [e, router, toast]);
  if (!e) return null;
  const left = Math.max(0, Math.ceil((e.at - now) / 1000));
  const undo = async () => {
    without(e.draft);
    try {
      await post("/api/admin/mail", { action: "stop", draft: e.draft });
      router.push(e.thread ? `/admin/mail/${e.box}/${e.thread}` : `/admin/mail/new?draft=${e.draft}`);
      heardHere(["mailboxes"]);
      router.refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[55] flex justify-center px-4 pb-[max(20px,env(safe-area-inset-bottom))] lg:left-[252px]">
      <div
        role="status"
        className="pointer-events-auto flex max-w-full animate-slide-up items-center gap-3 rounded-full bg-[#1C1C1C] py-1.5 pl-6 pr-2 text-[15px] text-white shadow-lg ring-1 ring-white/10"
      >
        <span className="min-w-0 truncate">
          Sending to {e.to}
          {left > 0 && (
            <span className="tabular-nums">
              {" "}
              in {left} {left === 1 ? "second" : "seconds"}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={undo}
          className="min-h-[44px] rounded-full px-4 font-semibold text-[#7BA6C2] hover:bg-white/10"
        >
          Undo
        </button>
      </div>
    </div>
  );
}
