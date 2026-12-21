import "server-only";
import { redirect } from "next/navigation";
import { marketingTabs } from "./marketing-page";

/** Tabs a person may use inside the Marketing hub (and a gate that sends them away if the module is off). */
export async function marketingGate(staff) {
  const tabs = await marketingTabs(staff);
  if (!tabs) redirect("/admin");
  return tabs;
}
