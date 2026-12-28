"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "@/lib/navigation";
import { connect } from "@/lib/live-client";

/** Told about every change this person may see: `useLive((what, uids) => …)`. The bell listens here. */
const EVENT = "zg-live";
export function useLive(fn) {
  const last = useRef(fn);
  useEffect(() => {
    last.current = fn;
  });
  useEffect(() => {
    const on = (e) => last.current(e.detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
}

/** Something this page just did, for the parts of it that count (the menu, the bell), without waiting for the news to
 *  come back. The page's own data is not loaded again. */
export const heardHere = (what) => window.dispatchEvent(new CustomEvent(EVENT, { detail: { what, mine: true } }));

const SETTLE = 700, // one action writes several records: wait for the last of them
  GAP = 3000, // never reload more often than this…
  BUSY = 30000; // …nor this, once a page has reloaded 10 times in a minute

/** Keeps the open page up to date: when something changes anywhere, the page's data loads again in place. What is
 *  being typed, open drawers and the scroll position stay as they are. Mount once per signed-in area. */
export default function LiveUpdates({ side = "customer" }) {
  const router = useRouter(),
    path = usePathname();
  // Signing in happens inside the account area, so a connection that was refused is tried again on the next page.
  const [refusedOn, setRefusedOn] = useState(null),
    refused = refusedOn === path,
    here = useRef(path);
  useEffect(() => {
    here.current = path;
  }, [path]);
  useEffect(() => {
    if (refused) return;
    let due = null,
      stale = false,
      me = null;
    const done = [];
    const reload = () => {
      due = null;
      if (document.visibilityState !== "visible") {
        stale = true;
        return;
      }
      stale = false;
      done.push(Date.now());
      if (done.length > 10) done.shift();
      router.refresh();
    };
    const soon = () => {
      if (due) return;
      const now = Date.now(),
        last = done[done.length - 1] || 0,
        gap = done.length === 10 && now - done[0] < 60000 ? BUSY : GAP;
      due = setTimeout(reload, Math.max(SETTLE, last + gap - now));
    };
    const show = () => {
      if (stale && document.visibilityState === "visible") soon();
    };
    document.addEventListener("visibilitychange", show);
    const c = connect(
      { side },
      {
        onOpen: (j) => {
          me = j.uid;
        },
        onEvent: (e) => {
          if (e.t !== "change") return;
          const mine = !e.what.includes("inbox") || !e.uids?.length || e.uids.includes(me);
          window.dispatchEvent(new CustomEvent(EVENT, { detail: { what: e.what, mine } }));
          if (e.what.some((w) => w !== "inbox")) soon();
        },
        onCheck: () => {
          window.dispatchEvent(new CustomEvent(EVENT, { detail: { what: ["inbox"], mine: true } }));
          soon();
        },
        onEnd: () => setRefusedOn(here.current),
      }
    );
    return () => {
      clearTimeout(due);
      document.removeEventListener("visibilitychange", show);
      c.close();
    };
  }, [side, router, refused]);
  return null;
}
