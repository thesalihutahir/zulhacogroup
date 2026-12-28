import "server-only";
import { can } from "@/lib/rbac";
import { loadDashData } from "@/lib/dash";
import { configStatus } from "@/lib/config-check";
import { protectedUid } from "@/lib/roles-store";
import { getStatus, preview } from "@/lib/testdata";

/** System health: the system dashboard data, which services are configured (never their values) and, for the
 *  protected owner only, the test-data status. Returns { denied } without system:view. `count`: also what a clear would
 *  remove. That asks Paystack and reads every record, so the web page asks for it after it has opened. */
export async function loadSystem(me, { count = false } = {}) {
  if (!can(me, "system:view")) return { denied: true };
  const [data, cfg] = [await loadDashData(me, "system"), configStatus()];
  const owner = me.uid === protectedUid();
  const [tdStatus, tdPreview] = owner ? await Promise.all([getStatus(), count ? preview() : null]) : [null, null];
  return { data, cfg, owner, tdStatus, tdPreview };
}
