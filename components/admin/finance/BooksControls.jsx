"use client";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { Select } from "@/components/ui/forms";
import { Button } from "@/components/ui/core";
import PaperButtons from "@/components/docs/PaperButtons";
import { useAct } from "../useAct";

/** Month and division pickers, plus Prepare now for the accountant or CFO. */
export default function BooksControls({ month, scope, months, scopes, canPrepare, prepared }) {
  const router = useRouter(),
    { busy, run } = useAct();
  const go = (patch) => router.push(`/admin/finance/books/month?${new URLSearchParams({ month, scope, ...patch })}`);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto] lg:items-end print:hidden">
      <Select value={scope} onChange={(v) => go({ scope: v })} ariaLabel="Division" options={scopes} />
      <Select value={month} onChange={(v) => go({ month: v })} ariaLabel="Month" options={months} />
      {canPrepare && (
        <Button
          variant="soft"
          size="sm"
          disabled={busy}
          onClick={() => run(() => post("/api/admin/books", { month }), "Books prepared.")}
        >
          {prepared ? "Prepare again" : "Prepare now"}
        </Button>
      )}
      <PaperButtons href={`/api/papers/books/${month}?scope=${scope}`} />
    </div>
  );
}
