"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { play } from "@/lib/sound";
import { Switch } from "@/components/ui/forms";
import { Item, Items } from "@/components/ui/rows";
import { useToast } from "@/components/ui/feedback";
import { Hint } from "@/components/admin/jobs/parts";

const ICON = { prints: "printer", multimedia: "film", apparel: "shirt", aid: "heart" };

/** One switch per division. Each saves at once. */
export default function DivisionSwitches({ start }) {
  const toast = useToast();
  const [list, setList] = useState(start),
    [busy, setBusy] = useState("");
  const flip = async (d, on) => {
    const put = (v) => setList((p) => p.map((x) => (x.id === d.id ? { ...x, on: v } : x)));
    setBusy(d.id);
    put(on);
    try {
      await post("/api/admin/settings/divisions", { division: d.id, on });
      play("tap", { voice: "admin" });
    } catch (e) {
      put(!on);
      play("error", { voice: "admin" });
      toast.error(e.message);
    }
    setBusy("");
  };
  const none = list.every((d) => !d.on);
  return (
    <div className="max-w-2xl">
      <Items label="Divisions">
        {list.map((d) => (
          <Item
            key={d.id}
            icon={ICON[d.id]}
            title={d.name}
            sub={d.on ? "Customers can send requests" : "Off. Its buttons lead to the contact page"}
          >
            <Switch
              ariaLabel={`${d.name} on the request form`}
              checked={d.on}
              disabled={!!busy}
              onChange={(on) => flip(d, on)}
            />
          </Item>
        ))}
      </Items>
      <Hint icon={none ? "alert" : "info"} className="mt-3 px-1">
        {none
          ? "Every division is off, so customers cannot send a request at all. The form asks them to contact us."
          : "With one division on, customers are not asked to choose. The front desk can still record a job for any division."}
      </Hint>
    </div>
  );
}
