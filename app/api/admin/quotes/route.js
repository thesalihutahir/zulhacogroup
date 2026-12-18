import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest, trackUrl } from "@/lib/api";
import { evaluateApproval, roleOfApprover } from "@/lib/core/approvals.js";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { notifyCapability } from "@/lib/notify";
import { esc, naira } from "@/lib/format";

const item = z.object({
  description: z.string().min(1).max(300),
  qty: z.number().positive().max(1e6),
  unitPrice: z.number().min(-1e9).max(1e9),
});
const save = z.object({
  requestId: z.string(),
  quoteId: z.string().optional(),
  items: z.array(item).min(1).max(40),
  notes: z.string().max(3000).optional(),
  validDays: z.number().int().min(1).max(90).default(14),
});
const total = (items) => Math.round(items.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 100) / 100;

export async function POST(req) {
  const b = await readJson(req);
  if (!b) return bad("Invalid request");
  const now = Date.now();

  if (b.action === "save" || b.action === "submit") {
    const p = save.safeParse(b);
    if (!p.success) return bad("Check the quote lines");
    const r = await loadRequest(p.data.requestId);
    if (!r) return bad("Request not found", 404);
    const g = await staffGuard("quotes:create", r.division);
    if (g.error) return g.error;
    const t = total(p.data.items);
    if (t < 0) return bad("Total cannot be negative");
    const status = b.action === "submit" ? "pending_approval" : "draft";
    let qref;
    if (p.data.quoteId) {
      qref = db().collection("quotes").doc(p.data.quoteId);
      const cur = await qref.get();
      if (!cur.exists || !["draft", "pending_approval"].includes(cur.data().status))
        return bad("Only drafts can be edited. Create a new version instead.");
      await qref.update({
        items: p.data.items,
        total: t,
        notes: p.data.notes || "",
        validDays: p.data.validDays,
        status,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      const prev = await db().collection("quotes").where("requestId", "==", r.id).get();
      qref = db().collection("quotes").doc();
      await qref.set({
        requestId: r.id,
        ref: r.ref,
        division: r.division,
        customerEmail: r.customerEmail,
        version: prev.size + 1,
        items: p.data.items,
        total: t,
        notes: p.data.notes || "",
        validDays: p.data.validDays,
        status,
        createdBy: g.staff.uid,
        createdByName: g.staff.name || g.staff.email,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    if (status === "pending_approval")
      await notifyCapability(
        "quotes:approve",
        r.division,
        {
          title: `Quote needs approval: ${r.ref}`,
          body: `₦${Number(t).toLocaleString("en-NG")}`,
          href: `/admin/requests/${r.id}`,
          type: "approval",
        },
        { excludeUid: g.staff.uid }
      );
    await audit(g.staff, `quote.${b.action}`, { id: qref.id, ref: r.ref }, { total: t });
    return json({ ok: true, id: qref.id });
  }

  if (b.action === "approve_send") {
    const qd = await db()
      .collection("quotes")
      .doc(String(b.quoteId || ""))
      .get();
    if (!qd.exists) return bad("Quote not found", 404);
    const q = snap(qd);
    if (!["draft", "pending_approval"].includes(q.status)) return bad("This quote has already been sent or closed.");
    const r = await loadRequest(q.requestId);
    const g = await staffGuard(null);
    if (g.error) return g.error;
    const settings = await getSettings();
    const chk = evaluateApproval({ quote: q, division: r.division, actor: g.staff, settings, map: g.staff.map });
    if (!chk.ok) return bad(chk.reason, 403);
    const approval = {
      uid: g.staff.uid,
      name: g.staff.name || g.staff.email,
      roleId: roleOfApprover(g.staff),
      at: now,
    };
    if (!chk.completes) {
      await qd.ref.update({ status: "pending_approval", approvals: FieldValue.arrayUnion(approval) });
      await audit(g.staff, "quote.approve_partial", { id: q.id, ref: r.ref }, { total: q.total });
      return json({
        ok: true,
        waiting: true,
        message: "Your approval is recorded. One more executive approval is needed before this quote is sent.",
      });
    }
    const old = await db().collection("quotes").where("requestId", "==", r.id).get();
    const batch = db().batch();
    old.docs.forEach((d) => {
      if (d.id !== q.id && d.data().status === "sent") batch.update(d.ref, { status: "superseded" });
    });
    batch.update(qd.ref, {
      status: "sent",
      approvals: FieldValue.arrayUnion(approval),
      approvedBy: g.staff.uid,
      approvedByName: g.staff.name || g.staff.email,
      approvedAt: FieldValue.serverTimestamp(),
      sentAt: FieldValue.serverTimestamp(),
      validUntil: now + q.validDays * 86400000,
    });
    batch.update(db().collection("requests").doc(r.id), {
      status: "quoted",
      ...(r.firstResponseAt ? {} : { firstResponseAt: FieldValue.serverTimestamp(), firstResponseMs: now }),
      history: FieldValue.arrayUnion({
        at: now,
        by: g.staff.name || g.staff.email,
        to: "quoted",
        note: `Quote v${q.version} sent (${naira(q.total)})`,
      }),
    });
    await batch.commit();
    await sendEmail({
      to: r.customerEmail,
      event: "quote.sent",
      subject: `Your quote for ${r.ref}`,
      html: wrap(
        "Your quote is ready",
        `<p>Total: <strong>${naira(q.total)}</strong>${q.notes ? `<br>${esc(q.notes)}` : ""}</p>${button(trackUrl(r), "Review and respond to your quote")}`
      ),
    });
    await audit(g.staff, "quote.approve_send", { id: q.id, ref: r.ref }, { total: q.total });
    return json({ ok: true });
  }

  if (b.action === "mark_accepted") {
    const qd = await db()
      .collection("quotes")
      .doc(String(b.quoteId || ""))
      .get();
    if (!qd.exists) return bad("Quote not found", 404);
    const q = snap(qd);
    const r = await loadRequest(q.requestId);
    const g = await staffGuard("requests:edit", r.division);
    if (g.error) return g.error;
    if (q.status !== "sent") return bad("Only a sent quote can be accepted.");
    await qd.ref.update({
      status: "accepted",
      respondedAt: FieldValue.serverTimestamp(),
      acceptedVia: `staff:${g.staff.name || g.staff.email}`,
      acceptedNote: String(b.note || "").slice(0, 300),
    });
    await db()
      .collection("requests")
      .doc(r.id)
      .update({
        status: "accepted",
        history: FieldValue.arrayUnion({
          at: now,
          by: g.staff.name || g.staff.email,
          to: "accepted",
          note: `Quote v${q.version} accepted on customer's behalf. ${String(b.note || "").slice(0, 200)}`,
        }),
      });
    await audit(g.staff, "quote.mark_accepted", { id: q.id, ref: r.ref });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
