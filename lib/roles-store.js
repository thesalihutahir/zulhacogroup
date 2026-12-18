import "server-only";
import { cache } from "react";
import { memo } from "./memo";
import { db, ser } from "./firebase-admin";
import { rolesMapWith, PROTECTED_UID_DEFAULT } from "./core/roles.js";

/** The one account nobody can change: the founder's Super Admin. Override with PROTECTED_SUPER_ADMIN_UID if ever needed. */
export const protectedUid = () => process.env.PROTECTED_SUPER_ADMIN_UID || PROTECTED_UID_DEFAULT;

/** Built-in roles plus any custom roles saved by admins. Loaded once per request. */
export const getRolesMap = cache(
  async () =>
    (await memo("roles", 30000, async () => {
      try {
        const s = await db().collection("roles").limit(200).get();
        return rolesMapWith(s.docs.map((d) => ({ id: d.id, ...ser(d.data()) })));
      } catch {
        return null;
      }
    })) || rolesMapWith([])
);
