import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { CAP_KEYS } from "@/lib/core/capabilities.js";
import { BUILTIN_ROLES, canDefineRole } from "@/lib/core/roles.js";
import { slugify } from "@/lib/format";
import { audit } from "@/lib/audit";
import { forget } from "@/lib/memo";

const schema = z.object({
  id: z.string().optional(),
  name: z.string().min(2).max(60),
  description: z.string().max(240).optional().default(""),
  scope: z.enum(["group", "division"]),
  capabilities: z.array(z.string()).min(1).max(120),
});

export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    b = await readJson(req);

  if (b?.action === "delete") {
    const id = String(b.id || "");
    if (BUILTIN_ROLES[id] || !id.startsWith("custom-")) return bad("Built-in roles cannot be deleted.", 403);
    const chk = canDefineRole(me, [], "group", me.map);
    if (!chk.ok) return bad(chk.reason, 403);
    const staff = await db().collection("staff").get();
    const using = staff.docs.filter((d) => (d.data().assignments || []).some((a) => a.roleId === id)).length;
    if (using) return bad(`This role is assigned to ${using} staff member(s). Remove it from them first.`, 409);
    await db().collection("roles").doc(id).delete();
    forget("roles");
    await audit(me, "role.delete", { id });
    return json({ ok: true });
  }

  const p = schema.safeParse(b);
  if (!p.success) return bad("Check the role details.");
  const r = p.data;
  const caps = [...new Set(r.capabilities)];
  if (caps.some((c) => !CAP_KEYS.includes(c))) return bad("Unknown permission in the list.");
  const chk = canDefineRole(me, caps, r.scope, me.map);
  if (!chk.ok) return bad(chk.reason, 403);
  const id = r.id || `custom-${slugify(r.name)}`;
  if (BUILTIN_ROLES[id]) return bad("That name is reserved for a built-in role.");
  const ref = db().collection("roles").doc(id);
  const ex = await ref.get();
  if (!r.id && ex.exists) return bad("A role with that name already exists.");
  if (r.id && !ex.exists) return bad("Role not found.", 404);
  await ref.set(
    {
      name: r.name,
      description: r.description,
      scope: r.scope,
      capabilities: caps,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: me.uid,
      ...(ex.exists ? {} : { createdAt: FieldValue.serverTimestamp(), createdBy: me.uid }),
    },
    { merge: true }
  );
  forget("roles");
  await audit(
    me,
    ex.exists ? "role.update" : "role.create",
    { id, label: r.name || id },
    { capabilities: caps.length }
  );
  return json({ ok: true, id });
}
