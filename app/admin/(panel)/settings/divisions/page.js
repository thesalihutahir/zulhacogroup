import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { DIVISION_IDS, quoteDivisions } from "@/lib/core/quote-divisions.js";
import { DIVISION_SHORT } from "@/lib/world";
import PageHead from "@/components/shell/PageHead";
import DivisionSwitches from "@/components/admin/DivisionSwitches";

export const metadata = { title: "Request form" };

/** Which divisions customers can choose on the website's request form. */
export default async function RequestFormDivisions() {
  const staff = await requireStaff();
  if (!can(staff, "settings:business") && !can(staff, "settings:edit")) redirect("/admin?denied=1");
  const on = quoteDivisions(await getSettings());
  return (
    <div>
      <PageHead title="Request form" sub="Choose the divisions customers can send a request to." />
      <DivisionSwitches start={DIVISION_IDS.map((id) => ({ id, name: `Zulhaco ${DIVISION_SHORT[id]}`, on: on[id] }))} />
    </div>
  );
}
