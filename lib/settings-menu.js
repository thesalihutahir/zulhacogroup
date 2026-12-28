import "server-only";
import { requireStaff } from "./session";
import { can } from "./rbac";
import { isSystemAccount } from "./core/roles.js";
import { getSettings } from "./settings";
import { navItemsFor } from "./nav";

/** The pages the signed-in person may open. */
export async function myPages() {
  const staff = await requireStaff();
  return navItemsFor(staff, (await getSettings()).modules, { can, system: isSystemAccount(staff) });
}
