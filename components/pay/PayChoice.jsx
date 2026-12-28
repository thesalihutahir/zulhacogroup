"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Icon } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";
import { useToast } from "@/components/ui/feedback";

/** Deposit or the whole job: the client chooses before paying. Choosing the whole job swaps the deposit invoice
 *  for one full invoice, then opens its pay page. */
export default function PayChoice({ number, jobRef, k, deposit, full }) {
  const router = useRouter(),
    toast = useToast();
  const [busy, setBusy] = useState(false);
  const pickFull = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const j = await post("/api/public/action", { action: "pay_in_full", ref: jobRef, k, number });
      router.push(j.payUrl);
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  return (
    <Items label="How much to pay now" className="mb-3">
      <Item icon="coins" title={`${deposit} now`} sub="You pay the rest when it is ready">
        <Icon name="check" size={22} className="shrink-0" />
      </Item>
      <Item
        icon="wallet"
        title={`${full}, all of it`}
        sub={busy ? "Changing to the full amount…" : "Nothing more to pay later"}
        onClick={pickFull}
      />
    </Items>
  );
}
