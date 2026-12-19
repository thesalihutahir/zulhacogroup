import { z } from "zod";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, siteUrl } from "@/lib/api";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { leaveDays, overlaps } from "@/lib/core/leave.js";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { esc } from "@/lib/format";

const request = z.object({
  type: z.string().min(1).max(30),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(500).optional().default(""),
});
const divisionsOf = (st) => [
  ...new Set((st.assignments || []).flatMap((a) => a.divisions || []).filter((d) => d !== "*")),
];

export async function POST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    settings = await getSettings();

  if (b?.action === "request") {
    const p = request.safeParse(b);
    if (!p.success) return bad("Check the dates and leave type.");
    const t = (settings.leaveTypes || []).find((x) => x.id === p.data.type);
    if (!t) return bad("Unknown leave type.");
    const days = leaveDays(p.data.start, p.data.end, settings.schedule);
    if (!days) return bad("Those dates contain no working days.");
    if (days > 90) return bad("Leave requests are limited to 90 working days at a time.");
    const mine = (await db().collection("leave").where("uid", "==", me.uid).limit(200).get()).docs
      .map(snap)
      .filter((l) => ["pending", "approved"].includes(l.status));
    if (mine.some((l) => overlaps(l, p.data))) return bad("You already have leave in that period.");
    const r = await db()
      .collection("leave")
      .add({
        uid: me.uid,
        name: who,
        divisions: divisionsOf(me),
        type: t.id,
        typeLabel: t.label,
        start: p.data.start,
        end: p.data.end,
        days,
        reason: p.data.reason,
        status: "pending",
        createdMs: Date.now(),
        createdAt: FieldValue.serverTimestamp(),
      });
    await sendEmail({
      to: settings.notifyEmails,
      event: "leave.requested",
      subject: `Leave request: ${who}`,
      html: wrap(
        "A leave request needs a decision",
        `<p>${esc(who)} requested ${days} working day(s) of ${esc(t.label)} (${esc(p.data.start)} to ${esc(p.data.end)}).</p>${button(`${siteUrl()}/admin/leave`, "Review leave requests")}`
      ),
    });
    await notifyCapability(
      "hr:leave_approve",
      divisionsOf(me)[0] || null,
      {
        title: `Leave request: ${who}`,
        body: `${days} working day(s) of ${t.label}`,
        href: "/admin/leave",
        type: "leave",
      },
      { excludeUid: me.uid }
    );
    await audit(me, "leave.request", { id: r.id, label: t.label }, { days });
    return json({ ok: true });
  }
  const d = await db()
    .collection("leave")
    .doc(String(b?.id || ""))
    .get();
  if (!d.exists) return bad("Leave request not found", 404);
  const l = snap(d);

  if (b.action === "cancel") {
    if (l.uid !== me.uid) return bad("You can only cancel your own leave.", 403);
    if (!["pending", "approved"].includes(l.status)) return bad("This request is closed.");
    await d.ref.update({ status: "cancelled", cancelledAt: FieldValue.serverTimestamp() });
    await audit(me, "leave.cancel", { id: l.id });
    return json({ ok: true });
  }
  if (b.action === "approve" || b.action === "reject") {
    if (l.uid === me.uid) return bad("You cannot decide your own leave request.", 403);
    if (l.status !== "pending") return bad("This request has already been decided.");
    const divs = l.divisions || [];
    const ok = divs.length
      ? divs.some((x) => can(me, "hr:leave_approve", x))
      : can(me, "hr:leave_approve") && visibleDivisions(me, "hr:leave_approve") === null;
    if (!ok) return bad("You cannot decide leave for this person.", 403);
    const to = b.action === "approve" ? "approved" : "rejected";
    await d.ref.update({
      status: to,
      decidedBy: who,
      decidedAt: FieldValue.serverTimestamp(),
      decisionNote: String(b.note || "").slice(0, 300),
    });
    const u = await db().collection("staff").doc(l.uid).get();
    if (u.exists && u.data().email)
      await sendEmail({
        to: u.data().email,
        event: "leave.decided",
        subject: `Your leave request was ${to}`,
        html: wrap(
          `Leave ${to}`,
          `<p>${esc(l.typeLabel)}: ${esc(l.start)} to ${esc(l.end)} (${l.days} working days).</p>${b.note ? `<p>${esc(b.note)}</p>` : ""}${button(`${siteUrl()}/admin/leave`, "Open leave")}`
        ),
      });
    await notifyUser(l.uid, {
      title: `Your leave was ${to}`,
      body: `${l.typeLabel}: ${l.start} to ${l.end}`,
      href: "/admin/leave",
      type: "leave",
    });
    await audit(me, `leave.${to}`, { id: l.id, label: l.name || l.email || null }, { days: l.days || null });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
