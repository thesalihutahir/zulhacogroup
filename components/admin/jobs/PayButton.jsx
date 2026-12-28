"use client";
import { useState } from "react";
import { usePathname, useRouter } from "@/lib/navigation";
import { Button } from "@/components/ui/core";
import TakePayment from "./TakePayment";

/** "Take payment" on a job. It stays on the page once nothing is owed (without its button), so the receipt of the last
 *  payment is not lost when the page refreshes behind it. `start` opens the sheet at once (after a new job, or when the customer agrees). */
export default function PayButton({ job, start = false, children = "Take payment", ...rest }) {
  const [open, setOpen] = useState(start && job.owed > 0);
  const router = useRouter(),
    path = usePathname();
  const close = () => {
    setOpen(false);
    if (start) router.replace(path, { scroll: false }); // so a refresh does not open the sheet again
  };
  return (
    <>
      {job.owed > 0 && (
        <Button onClick={() => setOpen(true)} {...rest}>
          {children}
        </Button>
      )}
      <TakePayment job={job} open={open} onClose={close} />
    </>
  );
}
