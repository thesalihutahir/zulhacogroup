"use client";
import { useState } from "react";
import { uploadTo } from "@/lib/firebase-client";
import { Icon } from "@/components/ui/core";
import { FileDropzone } from "@/components/ui/forms";

/** "Take a photo of the bill": one picture or PDF, sent to private storage. onChange gets { path, name } or null. */
export default function BillDrop({ value, onChange, onBusy }) {
  const [pct, setPct] = useState(null),
    [error, setError] = useState("");
  const take = async ([file]) => {
    setError("");
    if (file.size > 25 * 1024 * 1024) return setError("Use a file under 25 MB.");
    setPct(0);
    onBusy?.(true);
    try {
      const { path, name } = await uploadTo("staff/{uid}", file, setPct);
      onChange({ path, name });
    } catch (e) {
      setError(/sign in/.test(e.message) ? e.message : "The bill did not upload. Check the internet and try again.");
    }
    setPct(null);
    onBusy?.(false);
  };
  return (
    <div>
      {value ? (
        <div className="flex min-h-[52px] items-center gap-3 rounded-2xl bg-tint px-4">
          <Icon name="file" size={20} className="text-link" />
          <span className="min-w-0 flex-1 truncate font-medium">{value.name}</span>
          <button
            type="button"
            aria-label={`Remove ${value.name}`}
            onClick={() => onChange(null)}
            className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-muted hover:text-fg"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      ) : (
        <FileDropzone
          slim
          multiple={false}
          accept="image/*,application/pdf"
          onFiles={take}
          disabled={pct !== null}
          label={pct === null ? "Take a photo of the bill" : `Adding the bill, ${pct}%`}
        />
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger-fg">
          {error}
        </p>
      )}
    </div>
  );
}
