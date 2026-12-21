import "server-only";
import { can } from "@/lib/rbac";
import { loadDashData } from "@/lib/dash";
import { configStatus } from "@/lib/config-check";
import { protectedUid } from "@/lib/roles-store";
import { getStatus, preview } from "@/lib/testdata";

/** System health: the system dashboard data, which services are configured (never their values) and, for the
 *  protected owner only, the test-data status. Returns { denied } without system:view. */
export async function loadSystem(me) {
  if (!can(me, "system:view")) return { denied: true };
  const [data, cfg] = [await loadDashData(me, "system"), configStatus()];
  const owner = me.uid === protectedUid();
  const [tdStatus, tdPreview] = owner ? await Promise.all([getStatus(), preview()]) : [null, null];
  return { data, cfg, owner, tdStatus, tdPreview };
}
