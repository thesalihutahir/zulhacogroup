import { z } from "zod";
import crypto from "crypto";
import { adminAuth, db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { protectedUid } from "@/lib/roles-store";
import {
  canAssignRole,
  canManageUser,
  normalizeStaff,
  ALL_DIVISIONS,
  can,
  canSwitch,
  ownSwitches,
  hasRole,
  isSuper,
} from "@/lib/core/roles.js";
import { audit } from "@/lib/audit";
import { sendLetter } from "@/lib/email";
import { passwordUrl } from "@/lib/account-links";
import { welcomeStaff } from "@/lib/core/email-letters.js";
import { giveMailName, mailNameProblem, ownedBy } from "@/lib/mail";

const assignment = z.object({ roleId: z.string().min(2).max(80), divisions: z.array(z.string()).default([]) });
const schema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(120),
  title: z.string().max(120).optional().default(""),
  assignments: z.array(assignment).min(1).max(12),
  active: z.boolean().default(true),
  director: z.boolean().optional(),
  // What this person may do beyond, or short of, their positions (Settings > Staff and positions).
  switches: z.record(z.string(), z.boolean()).optional(),
  // The name before @zulhacogroup.com of their own company address ("" while they have none).
  mailName: z.string().trim().toLowerCase().max(60).optional(),
});

export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    map = me.map;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the staff details: " + p.error.issues.map((i) => i.path.join(".")).join(", "));
  const u = p.data,
    email = u.email.toLowerCase();
  for (const a of u.assignments) {
    if (!map[a.roleId]) return bad(`Unknown position: ${a.roleId}`);
    if (a.divisions.some((d) => d !== "*" && !ALL_DIVISIONS.includes(d))) return bad("Unknown division.");
    if (map[a.roleId].scope === "division" && !a.divisions.length)
      return bad(`${map[a.roleId].name} needs at least one division.`);
  }
  let user = null,
    existingDoc = null;
  try {
    user = await adminAuth().getUserByEmail(email);
  } catch {}
  if (user) existingDoc = await db().collection("staff").doc(user.uid).get();
  if (user && user.uid === protectedUid()) {
    await audit(me, "user.blocked_protected", { id: user.uid }, { email });
    return bad("The protected Super Admin cannot be changed by anyone.", 403);
  }
  const target = existingDoc?.exists ? normalizeStaff(user.uid, existingDoc.data(), protectedUid()) : null;
  const isNew = !existingDoc?.exists;
  const mayCreate = isSuper(me) || hasRole(me, "ceo") || can(me, "users:manage_staff", null, map);
  const mayManage = target
    ? canManageUser(me, target, map)
    : mayCreate
      ? { ok: true }
      : { ok: false, reason: "You cannot create staff accounts." };
  if (!mayManage.ok) return bad(mayManage.reason, 403);
  // The technical Super Admin may set up the first CEO; after that, roles that handle money are the CEO's to give.
  const allStaff = await db().collection("staff").get();
  const ceoExists = allStaff.docs.some(
    (d) =>
      d.id !== user?.uid && d.data().active !== false && (d.data().assignments || []).some((a) => a.roleId === "ceo")
  );
  const opts = { ceoExists };
  for (const a of u.assignments) {
    const c = canAssignRole(me, a.roleId, a.divisions, target, map, opts);
    if (!c.ok) return bad(c.reason, 403);
  }
  if (target) {
    // you cannot take away a position you could not have given (positions that no longer exist can go)
    const keep = new Set(u.assignments.map((a) => a.roleId));
    for (const a of target.assignments)
      if (!keep.has(a.roleId) && map[a.roleId]) {
        const c = canAssignRole(me, a.roleId, a.divisions, target, map, opts);
        if (!c.ok) return bad("You cannot take away a position above your level: " + c.reason, 403);
      }
  }
  // Single permissions: only the ones that differ from the positions are kept, and only changes are checked.
  const before = target?.switches || {},
    switches = u.switches ? ownSwitches(u.assignments, u.switches, map) : ownSwitches(u.assignments, before, map);
  for (const id of new Set([...Object.keys(before), ...Object.keys(switches)])) {
    if (switches[id] === before[id]) continue;
    const on = switches[id] ?? !before[id];
    const c = canSwitch(me, id, on, u.assignments, map, opts);
    if (!c.ok) return bad(c.reason, 403);
  }
  if (user && user.uid === me.uid && !u.active) return bad("You cannot deactivate yourself.");
  // Only the owner account or a director may mark someone as a company director (it opens the share registers).
  const mayDirect = !!me.protected || me.director === true;
  const directorChange = u.director !== undefined && u.director !== (target?.director === true);
  if (directorChange && !mayDirect) return bad("Only a company director can change who is a director.", 403);
  // Once given, an address is renamed but never taken back: customers may be writing to it. Can sign in stops their use.
  const mailName = u.mailName || "",
    // The directors have theirs already.
    newName = mailName && mailName !== target?.mailName && !ownedBy({ ...target, email });
  if (!mailName && u.mailName !== undefined && target?.mailName)
    return bad("Their company email can be changed but not removed. To stop it, switch off Can sign in.");
  if (newName) {
    const wrong = await mailNameProblem(mailName, target);
    if (wrong) return bad(wrong);
  }
  if (!user)
    user = await adminAuth().createUser({
      email,
      displayName: u.name,
      password: crypto.randomBytes(18).toString("base64url"),
      emailVerified: false,
    });
  await adminAuth().setCustomUserClaims(user.uid, { staff: true });
  await adminAuth().updateUser(user.uid, { disabled: !u.active, displayName: u.name });
  if (!u.active) await adminAuth().revokeRefreshTokens(user.uid);
  if (newName && !(await giveMailName(mailName, user.uid)))
    return bad("That company email was given to someone else just now. Choose another name.");
  await db()
    .collection("staff")
    .doc(user.uid)
    .set(
      {
        email,
        name: u.name,
        title: u.title,
        assignments: u.assignments,
        switches,
        roles: null,
        divisions: null,
        active: u.active,
        ...(directorChange ? { director: u.director } : {}),
        ...(newName ? { mailName } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  const resetLink = isNew
    ? passwordUrl(await adminAuth().generatePasswordResetLink(email), { staff: true, first: true })
    : null;
  // The link is also shown to whoever added them, in case the email does not arrive.
  const sent =
    resetLink &&
    (await sendLetter({
      to: email,
      event: "staff.welcome",
      ...welcomeStaff({
        name: u.name,
        position: u.assignments.map((a) => map[a.roleId]?.label || map[a.roleId]?.name || a.roleId).join(", "),
        href: resetLink,
      }),
    }));
  await audit(
    me,
    isNew ? "user.create" : "user.update",
    { id: user.uid, label: u.name || email },
    {
      email,
      roles: u.assignments.map((a) => a.roleId),
      switches,
      ...(directorChange ? { director: u.director } : {}),
      ...(newName ? { mailName } : {}),
    }
  );
  return json({ ok: true, resetLink, emailed: sent?.status === "sent" });
}
