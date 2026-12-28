"use client";
import { useState } from "react";
import { Button } from "@/components/ui/core";

/** Something to paste elsewhere, with a copy button. */
export default function CopyLine({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-2">
      <code className="block break-all rounded-2xl bg-tint px-4 py-3 text-sm">{text}</code>
      <Button
        size="sm"
        variant="soft"
        icon={done ? "check" : "copy"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setDone(true);
            setTimeout(() => setDone(false), 2500);
          } catch {}
        }}
      >
        {done ? "Copied" : label}
      </Button>
    </div>
  );
}
