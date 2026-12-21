import { z } from "zod";
import { pushToCustomer } from "@/lib/push";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest, trackUrl } from "@/lib/api";
import { evaluateApproval, roleOfApprover, overrideStatus, strictest, needsDirector } from "@/lib/core/approvals.js";
import { billAccepted } from "@/lib/orders";
import { notifyUser } from "@/lib/notify";
import { price, pricingRules, overrideNeeded } from "@/lib/core/pricing.js";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { esc, naira } from "@/lib/format";

const item = z.object({
  description: z.string().min(1).max(300),
  qty: z.number().positive().max(1e6),
  unitPrice: z.number().min(-1e9).max(1e9),
  // A line priced from the price list: the server works out its list and lowest price again from these.
  priceItemId: z.string().max(60).optional(),
  options: z.array(z.number().int().min(0).max(19)).max(20).optional(),
  urgent: z.boolean().optional(),
  kind: z.enum(["job", "design"]).optional(),
});
const save = z.object({
  requestId: z.string(),
  quoteId: z.string().optional(),
  items: z.array(item).min(1).max(40),
  notes: z.string().max(3000).optional(),
  validDays: z.number().int().min(1).max(90).optional(),
  overrideReason: z.string().max(500).optional(),
});

/** Add each list-priced line's list and lowest unit price, worked out here (never trusted from the browser). */
async function checkLines(items, rules) {
  const ids = [...new Set(items.map((i) => i.priceItemId).filter(Boolean))];
  const docs = Object.fromEntries(
    (await Promise.all(ids.map((id) => db().collection("priceItems").doc(id).get())))
      .filter((d) => d.exists)
      .map((d) => [d.id, d.data()])
  );
  return items.map((l) => {
    const out = { description: l.description, qty: l.qty, unitPrice: l.unitPrice };
    if (l.kind === "design") {
      out.kind = "design";
      out.listUnitPrice = out.floorUnitPrice = rules.designMin;
    } else if (l.priceItemId && docs[l.priceItemId]) {
      const p = price(docs[l.priceItemId], l.qty, { options: l.options || [], urgent: !!l.urgent, rules });
      Object.assign(out, {
        priceItemId: l.priceItemId,
        options: l.options || [],
        urgent: !!l.urgent,
        listUnitPrice: p.unitPrice,
        floorUnitPrice: p.floorUnit,
      });
    }
    if (out.listUnitPrice !== undefined) out.override = overrideNeeded(out);
    return out;
  });
}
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

/** Send a quote to the client: older sent versions are replaced, the request is marked Quoted, the client is told. */
async function deliver(q, r, staff) {
  const now = Date.now();
  const old = await db().collection("quotes").where("requestId", "==", r.id).get();
  const batch = db().batch();
  old.docs.forEach((d) => {
    if (d.id !== q.id && d.data().status === "sent") batch.update(d.ref, { status: "superseded" });
  });
  batch.update(db().collection("quotes").doc(q.id), {
    status: "sent",
    sentBy: staff.uid,
    sentByName: staff.name || staff.email,
    sentAt: FieldValue.serverTimestamp(),
    validUntil: now + q.validDays * 86400000,
  });
  batch.update(db().collection("requests").doc(r.id), {
    status: "quoted",
    ...(r.firstResponseAt ? {} : { firstResponseAt: FieldValue.serverTimestamp(), firstResponseMs: now }),
    history: FieldValue.arrayUnion({
      at: now,
      by: staff.name || staff.email,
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
      `<p>Total: <strong>${naira(q.total)}</strong>${q.notes ? `<br>${esc(q.notes)}` : ""}</p>${button(trackUrl(r), "Review and accept your quote")}`
    ),
  });
  await pushToCustomer(r.customerEmail, {
    title: "Your quote is ready",
    body: `${r.ref}: ${naira(q.total)}. Tap to review it.`,
    href: `/account/jobs/${encodeURIComponent(r.ref)}`,
  });
}
const total = (items) => Math.round(items.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 100) / 100;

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
    const t = total(items);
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
      await qref.update({ ...fields, approvals: [], updatedAt: FieldValue.serverTimestamp() });
    } else {
      const prev = await db().collection("quotes").where("requestId", "==", r.id).get();
      qref = db().collection("quotes").doc();
      await qref.set({
        requestId: r.id,
        ref: r.ref,
        division: r.division,
        customerEmail: r.customerEmail,
        version: prev.size + 1,
        ...fields,
        createdBy: g.staff.uid,
        createdByName: g.staff.name || g.staff.email,
        createdAt: FieldValue.serverTimestamp(),
      });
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
          body: `₦${Number(t).toLocaleString("en-NG")} by ${g.staff.name || g.staff.email}`,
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
    const { invoice } = await billAccepted({
      quote: q,
      request: { ...r, status: "accepted" },
      by: g.staff.name || g.staff.email,
    });
    await audit(g.staff, "quote.mark_accepted", { id: q.id, ref: r.ref });
    return json({ ok: true, invoice: invoice?.number || null });
  }
  return bad("Unknown action");
}
