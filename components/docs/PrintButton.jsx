"use client";
import { Button } from "@/components/ui/core";

export default function PrintButton({ label = "Print or save as PDF" }) {
  return (
    <Button variant="outline" size="sm" icon="file" onClick={() => window.print()} className="print:hidden">
      {label}
    </Button>
  );
}
