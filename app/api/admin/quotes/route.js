import { naira } from "@/lib/format";
import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest } from "@/lib/api";
import { evaluateApproval, roleOfApprover, overrideStatus, strictest, needsDirector } from "@/lib/core/approvals.js";
import { quoteItem, checkLines, quoteTotal, createQuote, deliver, acceptForCustomer } from "@/lib/quotes";
import { notifyUser } from "@/lib/notify";
import { pricingRules } from "@/lib/core/pricing.js";
import { getSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";

const save = z.object({
  requestId: z.string(),
  quoteId: z.string().optional(),
  items: z.array(quoteItem).min(1).max(40),
  notes: z.string().max(3000).optional(),
  validDays: z.number().int().min(1).max(90).optional(),
  overrideReason: z.string().max(500).optional(),
});

const activeDirectors = async () =>
  (await db().collection("staff").where("director", "==", true).get()).docs.filter((d) => d.data().active !== false)
    .length;
const needsDirectorCheck = (q) => !!q.overrideNeed && q.overrideNeed !== "none";
async function notifyDirectors(payload, excludeUid) {
  const s = await db().collection("staff").where("director", "==", true).get();
  await Promise.all(
    s.docs.filter((d) => d.data().active !== false && d.id !== excludeUid).map((d) => notifyUser(d.id, payload))
  );
}

export async function POST(req) {
  const b = await readJson(req);
  if (!b) return bad("Invalid request");
  const now = Date.now();

  // "send" (old app builds say "submit"): Sales send any quote straight to the client. Only a price below the list
  // waits for a director (the money rules). "save" keeps a draft.
  if (b.action === "save" || b.action === "submit" || b.action === "send") {
    const p = save.safeParse(b);
    if (!p.success) return bad("Check the quote lines");
    const r = await loadRequest(p.data.requestId);
    if (!r) return bad("Request not found", 404);
    const g = await staffGuard("quotes:create", r.division);
    if (g.error) return g.error;
    if (b.action !== "save" && ["accepted", "converted"].includes(r.status))
      return bad("The client has already accepted a quote for this job.");
    const settings = await getSettings();
    const rules = pricingRules(settings.pricingRules);
    const items = await checkLines(p.data.items, rules);
    const overrideNeed = strictest(items.map((i) => i.override || "none"));
    const validDays = p.data.validDays || rules.quoteValidDays;
    const t = quoteTotal(items);
    if (t < 0) return bad("Total cannot be negative");
    const fields = {
      items,
      total: t,
      overrideNeed,
      overrideReason: (p.data.overrideReason || "").trim(),
      notes: p.data.notes || "",
      validDays,
      status: "draft",
    };
    let qref;
    if (p.data.quoteId) {
      qref = db().collection("quotes").doc(p.data.quoteId);
      const cur = await qref.get();
      if (!cur.exists || !["draft", "pending_approval"].includes(cur.data().status))
        return bad("Only drafts can be edited. Create a new version instead.");
      await qref.update({ ...fields, approvals: [], declined: null, updatedAt: FieldValue.serverTimestamp() });
    } else {
      qref = db()
        .collection("quotes")
        .doc((await createQuote(r, g.staff, fields)).id);
    }
    if (b.action === "save") {
      await audit(g.staff, "quote.save", { id: qref.id, ref: r.ref }, { total: t });
      return json({ ok: true, id: qref.id });
    }
    const q = { id: qref.id, ...(await qref.get()).data() };
    const dirs = needsDirectorCheck(q) ? await activeDirectors() : 0;
    if (needsDirector(q, dirs)) {
      const ov = overrideStatus({
        need: q.overrideNeed,
        approvals: [],
        actor: null,
        activeDirectors: dirs,
        reason: q.overrideReason,
      });
      if (ov.blocked) return bad(ov.message);
      await qref.update({ status: "pending_approval" });
      await notifyDirectors(
        {
          title: `Price cut needs a director: ${r.ref}`,
          body: `${naira(t)} by ${g.staff.name || g.staff.email}`,
          href: "/admin/approvals",
          type: "approval",
        },
        g.staff.uid
      );
      await audit(g.staff, "quote.submit", { id: q.id, ref: r.ref }, { total: t });
      return json({
        ok: true,
        id: q.id,
        waiting: true,
        message: `${ov.message || "A director must approve this price."} The quote goes to the client once approved.`,
      });
    }
    await deliver(q, r, g.staff);
    await audit(g.staff, "quote.send", { id: q.id, ref: r.ref }, { total: t });
    return json({ ok: true, id: q.id, sent: true });
  }

  // A director approves a price cut; once the rule is met the quote goes to the client.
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
    const dirs = await activeDirectors();
    const chk = evaluateApproval({ quote: q, actor: g.staff, activeDirectors: dirs });
    if (!chk.ok) return bad(chk.reason, 403);
    const approval = {
      uid: g.staff.uid,
      name: g.staff.name || g.staff.email,
      roleId: roleOfApprover(g.staff),
      director: true,
      at: now,
    };
    if (!chk.completes) {
      await qd.ref.update({ status: "pending_approval", approvals: FieldValue.arrayUnion(approval) });
      await audit(g.staff, "quote.approve_partial", { id: q.id, ref: r.ref }, { total: q.total });
      return json({ ok: true, waiting: true, message: `Your approval is recorded. ${chk.reason}` });
    }
    await qd.ref.update({
      approvals: FieldValue.arrayUnion(approval),
      approvedBy: g.staff.uid,
      approvedByName: approval.name,
      approvedAt: FieldValue.serverTimestamp(),
    });
    await deliver(q, r, g.staff);
    await audit(g.staff, "quote.approve_send", { id: q.id, ref: r.ref }, { total: q.total });
    return json({ ok: true });
  }

  // A director says no to a price cut: the quote goes back to a draft, with the reason, for whoever wrote it.
  if (b.action === "decline_price") {
    const g = await staffGuard(null);
    if (g.error) return g.error;
    if (g.staff.director !== true) return bad("Only a director can decide a price below the list.", 403);
    const reason = String(b.reason || "")
      .trim()
      .slice(0, 300);
    if (!reason) return bad("Say why, so the price can be put right.");
    const ref = db()
      .collection("quotes")
      .doc(String(b.quoteId || ""));
    const by = g.staff.name || g.staff.email;
    const q = await db().runTransaction(async (t) => {
      const d = await t.get(ref);
      if (!d.exists || d.data().status !== "pending_approval") return null;
      t.update(ref, { status: "draft", approvals: [], declined: { uid: g.staff.uid, by, reason, at: now } });
      return snap(d);
    });
    if (!q) return bad("This quote is no longer waiting for a director.");
    if (q.createdBy !== g.staff.uid)
      await notifyUser(q.createdBy, {
        title: `Price not approved: ${q.ref}`,
        body: `${by}: ${reason}`,
        href: `/admin/jobs/${q.requestId}`,
        type: "approval",
      });
    await audit(g.staff, "quote.decline_price", { id: q.id, ref: q.ref }, { total: q.total, reason });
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
    const g = await staffGuard("quotes:create", r.division);
    if (g.error) return g.error;
    if (q.status !== "sent") return bad("Only a sent quote can be accepted.");
    const { invoice } = await acceptForCustomer(q, r, g.staff, b.note);
    await audit(g.staff, "quote.mark_accepted", { id: q.id, ref: r.ref });
    return json({ ok: true, invoice: invoice?.number || null });
  }
  return bad("Unknown action");
}
