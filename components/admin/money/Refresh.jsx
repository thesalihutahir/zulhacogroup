"use client";
import { useTransition } from "react";
import { useRouter } from "@/lib/navigation";
import { Button, Icon, Spinner } from "@/components/ui/core";

/** Ask for the figures again. `plain`: the small white word beside "Updated today, 4:42 PM" on the dark card. */
export default function Refresh({ plain = false }) {
  const router = useRouter(),
    [busy, start] = useTransition();
  const go = () => start(() => router.refresh());
  if (!plain)
    return (
      <Button variant="soft" size="sm" icon="refresh" loading={busy} onClick={go} className="!bg-card shadow-sm">
        Refresh
      </Button>
    );
  return (
    <button
      type="button"
      onClick={go}
      disabled={busy}
      className="-my-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-[13px] font-semibold text-on-band"
    >
      {busy ? <Spinner size={15} /> : <Icon name="refresh" size={15} />}
      Refresh
    </button>
  );
}
