"use client";
import { useState } from "react";
import { useRouter } from "@/lib/navigation";
import { useToast } from "@/components/ui/feedback";

/** Runs an async action with a busy flag, toasts the result and refreshes the page data. */
export function useAct() {
  const router = useRouter(),
    toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn, okMsg = "Saved.") => {
    setBusy(true);
    try {
      const r = await fn();
      toast.success(r?.message || okMsg);
      router.refresh();
      setBusy(false);
      return r || true;
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
      return null;
    }
  };
  return { busy, run, router };
}
