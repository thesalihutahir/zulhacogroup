"use client";
import { useState } from "react";
import { Button } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";

/** Print opens the printer screen; Download saves an A4 PDF to the device with a clear file name. */
export default function PrintButton({ label = "Print", download = true, fileName }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      const { downloadPdf } = await import("./download-pdf");
      await downloadPdf(fileName);
    } catch (e) {
      console.error("download", e);
      toast.error("The download did not work. Try again, or use Print and choose Save as PDF.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button variant="outline" size="sm" icon="printer" onClick={() => window.print()}>
        {label}
      </Button>
      {download && (
        <Button size="sm" icon="download" onClick={save} loading={busy}>
          {busy ? "Preparing…" : "Download PDF"}
        </Button>
      )}
    </div>
  );
}
