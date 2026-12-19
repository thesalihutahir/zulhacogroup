import { Button } from "@/components/ui/core";

/** Opens our own payment page for the invoice (bank transfer, USSD or card). */
export default function PayInvoiceButton({ number, k, amount, onBand = false }) {
  return (
    <Button
      href={`/invoice/${encodeURIComponent(number)}/pay${k ? `?k=${encodeURIComponent(k)}` : ""}`}
      size="lg"
      icon="arrow"
      className={`print:hidden ${onBand ? "w-full !bg-on-band !text-band sm:w-auto" : ""}`}
    >
      Pay {amount} now
    </Button>
  );
}
