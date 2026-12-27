"use client";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/core";
import TakePayment from "./TakePayment";

/** "Take payment" on a job. `start` opens the sheet at once (after a new job, or when the customer agrees). */
export default function PayButton({ job, start = false, children = "Take payment", ...rest }) {
  const [open, setOpen] = useState(start);
  const router = useRouter(),
    path = usePathname();
  const close = () => {
    setOpen(false);
    if (start) router.replace(path, { scroll: false }); // so a refresh does not open the sheet again
  };
  return (
    <>
      <Button icon="wallet" onClick={() => setOpen(true)} {...rest}>
        {children}
      </Button>
      <TakePayment job={job} open={open} onClose={close} />
    </>
  );
}
