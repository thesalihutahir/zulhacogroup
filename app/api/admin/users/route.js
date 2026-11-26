import { z } from "zod";
import { adminAuth, db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { ALL_ROLES } from "@/lib/rbac";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";
import crypto from "crypto";

const schema = z.object({
  email: z.string().email(), name: z.string().min(2).max(120),
  roles: z.array(z.enum(ALL_ROLES)).min(1), divisions: z.array(z.string().refine((d) => d in DIVISION_CODES)).default([]), active: z.boolean().default(true),
});

export async function POST(req) {
  const g = await staffGuard("users:manage");
  if (g.error) return g.error;
  const me = g.staff, isSuper = me.roles.includes("super_admin");
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the user details");
  const u = p.data;
  if (u.roles.includes("super_admin") && !isSuper) return bad("Only a Super Admin can assign the Super Admin role.", 403);
  const email = u.email.toLowerCase();
  let user;
  try { user = await adminAuth().getUserByEmail(email); }
  catch { user = await adminAuth().createUser({ email, displayName: u.name, password: crypto.randomBytes(18).toString("base64url"), emailVerified: false }); }
  const existing = await db().collection("staff").doc(user.uid).get();
  if (existing.exists && existing.data().roles?.includes("super_admin") && !isSuper) return bad("Only a Super Admin can change a Super Admin.", 403);
  if (user.uid === me.uid && !u.active) return bad("You cannot deactivate yourself.");
  await adminAuth().setCustomUserClaims(user.uid, { staff: true });
  await adminAuth().updateUser(user.uid, { disabled: !u.active, displayName: u.name });
  if (!u.active) await adminAuth().revokeRefreshTokens(user.uid);
  await db().collection("staff").doc(user.uid).set({ email, name: u.name, roles: u.roles, divisions: u.divisions, active: u.active, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  const resetLink = existing.exists ? null : await adminAuth().generatePasswordResetLink(email);
  await audit(me, existing.exists ? "user.update" : "user.create", { id: user.uid }, { email, roles: u.roles });
  return json({ ok: true, resetLink }); // share the link securely: it lets the new user set a password
}
