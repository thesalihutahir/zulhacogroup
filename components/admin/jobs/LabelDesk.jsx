"use client";
import { useState } from "react";
import PaperButtons from "@/components/docs/PaperButtons";
import { IconButton } from "@/components/ui/core";

/** How many packages the job goes out in, and the labels for them (1 of 3, 2 of 3 …). */
export default function LabelDesk({ id }) {
  const [n, setN] = useState(1);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-card bg-card p-[18px] shadow-sm">
        <div>
          <p className="font-semibold">Packages</p>
          <p className="text-[13px] text-muted">One label for each</p>
        </div>
        <div className="flex items-center gap-2">
          <IconButton icon="minus" label="One package less" size={44} disabled={n < 2} onClick={() => setN(n - 1)} />
          <output className="w-8 text-center text-xl font-bold tabular-nums">{n}</output>
          <IconButton icon="plus" label="One package more" size={44} disabled={n > 49} onClick={() => setN(n + 1)} />
        </div>
      </div>
      <PaperButtons href={`/api/papers/label/${id}?n=${n}`} printLabel={n > 1 ? `Print ${n} labels` : "Print label"} />
    </div>
  );
}
