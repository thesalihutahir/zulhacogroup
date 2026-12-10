"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";

export default function PayInvoiceButton({ number, k, amount }) {
  const toast = useToast(), [busy, setBusy] = useState(false);
  return <Button size="lg" icon="arrow" loading={busy} className="print:hidden" onClick={async () => { setBusy(true); try { const r = await post("/api/invoices/pay", { number, k }); window.location.href = r.url; } catch (e) { toast.error(e.message); setBusy(false); } }}>Pay {amount} online</Button>;
}
