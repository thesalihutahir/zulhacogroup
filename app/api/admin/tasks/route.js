import { z } from "zod";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, siteUrl } from "@/lib/api";
import { can } from "@/lib/rbac";
import { can as coreCan, normalizeStaff } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { DIVISION_CODES } from "@/lib/constants";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { esc } from "@/lib/format";
import { idempotent } from "@/lib/idempotency";

const item = z.object({ id: z.string().max(40), text: z.string().min(1).max(200), done: z.boolean() });
const fields = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000).optional().default(""),
  division: z.string().refine((d) => d in DIVISION_CODES),
  assignedTo: z.string().max(80).optional().nullable(),
  dueDate: z.string().max(10).optional().nullable(),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  checklist: z.array(item).max(30).default([]),
  related: z
    .object({ type: z.enum(["request", "order"]), id: z.string().max(80), ref: z.string().max(40) })
    .optional()
    .nullable(),
});
const STATUS = ["todo", "doing", "done"];

/** The person a task goes to: active, and holding a role that takes tasks in that division. */
async function assignee(uid, division, map) {
  if (!uid) return { uid: null, name: null, email: null };
  const s = await db().collection("staff").doc(uid).get();
  if (!s.exists || s.data().active === false) return null;
  const who = normalizeStaff(uid, s.data(), protectedUid());
  if (!coreCan(who, "tasks:view_own", division === "group" ? null : division, map)) return null;
  return { uid, name: s.data().name || s.data().email, email: s.data().email };
}

async function handlePOST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email;

  if (b?.action === "create" || b?.action === "update") {
    const p = fields.safeParse(b.task);
    if (!p.success) return bad("Check the task details.");
    const t = p.data;
    if (!can(me, "tasks:assign", t.division)) return bad("You cannot assign tasks in this division.", 403);
    const a = await assignee(t.assignedTo || null, t.division, me.map);
    if (!a) return bad("That person does not take tasks in this division.");
    const base = { ...t, assignedTo: a.uid, assignedName: a.name, updatedAt: FieldValue.serverTimestamp() };
    let id = b.id;
    if (b.action === "create") {
      const ref = await db()
        .collection("tasks")
        .add({
          ...base,
          status: "todo",
          createdBy: me.uid,
          createdByName: who,
          createdAt: FieldValue.serverTimestamp(),
        });
      id = ref.id;
    } else {
      const cur = await db()
        .collection("tasks")
        .doc(String(id || ""))
        .get();
      if (!cur.exists) return bad("Task not found", 404);
      if (!can(me, "tasks:assign", cur.data().division)) return bad("You cannot edit this task.", 403);
      await cur.ref.update(base);
    }
    if (a.uid && a.uid !== me.uid && (b.action === "create" || b.prevAssignee !== a.uid))
      await notifyUser(a.uid, {
        title: `New task: ${t.title}`,
        body: t.dueDate ? `Due ${t.dueDate}` : "",
        href: "/admin/tasks",
        type: "task",
      });
    if (a.email && a.uid !== me.uid && (b.action === "create" || b.prevAssignee !== a.uid))
      await sendEmail({
        to: a.email,
        event: "task.assigned",
        subject: `New task: ${t.title}`,
        html: wrap(
          "A task was assigned to you",
          `<p>${esc(t.title)}</p>${t.dueDate ? `<p>Due ${esc(t.dueDate)}</p>` : ""}${button(`${siteUrl()}/admin/tasks`, "Open my tasks")}`
        ),
      });
    await audit(
      me,
      `task.${b.action}`,
      { id, label: t.title },
      { division: t.division, to: a.name || null, reassigned: b.action === "update" && b.prevAssignee !== a.uid }
    );
    return json({ ok: true, id });
  }

  if (b?.action === "progress") {
    const d = await db()
      .collection("tasks")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Task not found", 404);
    const t = snap(d);
    if (t.assignedTo !== me.uid && !can(me, "tasks:assign", t.division))
      return bad("This task is not assigned to you.", 403);
    const patch = { updatedAt: FieldValue.serverTimestamp() };
    if (b.status) {
      if (!STATUS.includes(b.status)) return bad("Invalid status");
      patch.status = b.status;
      patch.completedAt = b.status === "done" ? FieldValue.serverTimestamp() : null;
    }
    if (Array.isArray(b.checklist)) {
      const c = z.array(item).max(30).safeParse(b.checklist);
      if (!c.success) return bad("Check the checklist.");
      patch.checklist = c.data;
    }
    await d.ref.update(patch);
    await audit(me, "task.progress", { id: t.id, label: t.title }, { status: b.status || null });
    return json({ ok: true });
  }

  if (b?.action === "delete") {
    const d = await db()
      .collection("tasks")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Task not found", 404);
    if (!can(me, "tasks:assign", d.data().division)) return bad("You cannot delete this task.", 403);
    await d.ref.delete();
    await audit(me, "task.delete", { id: d.id, label: d.data().title });
    return json({ ok: true });
  }
  return bad("Unknown action");
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "tasks");
