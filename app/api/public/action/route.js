import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, loadRequestByRef, siteUrl, sameOrigin, customerEmail, keyMatches, trackKeyFor } from "@/lib/api";
import { mayAct } from "@/lib/core/customer-access.js";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { esc, naira } from "@/lib/format";
import { billAccepted, switchToFull } from "@/lib/orders";
import { moveOrder, closeJob, balanceToPay } from "@/lib/jobs";

// Customer actions from the tracking page or account: message, accept/reject quote, approve proof / ask for changes.
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "action", 30, 60000, { shared: false })) return bad("Too many actions. Slow down.", 429);
  const b = await readJson(req);
  const r = b?.ref ? await loadRequestByRef(String(b.ref)) : null;
  if (!r) return bad("Not authorised", 403);
  const allowed = mayAct({ request: r, action: b.action, keyOk: keyMatches(r, b.k), sessionEmail: await customerEmail() });
  if (!allowed.ok) return bad(allowed.reason, allowed.needsLogin ? 401 : 403);
  const now = Date.now();
  const reqRef = db().collection("requests").doc(r.id);
  const settings = await getSettings();
  const inbox = [...new Set([settings.divisionEmails?.[r.division], r.assignedEmail, ...(settings.notifyEmails || [])].filter(Boolean))];
  const ping = async (subject, text) => { if (r.assignedTo) await notifyUser(r.assignedTo, { title: subject, body: text, href: `/admin/jobs/${r.id}`, type: "request" }); else await notifyCapability("requests:edit", r.division, { title: subject, body: text, href: `/admin/jobs/${r.id}`, type: "request" }); return sendEmail({ to: inbox, event: "customer.action", subject, html: wrap(subject, `<p>${esc(text)}</p>${button(`${siteUrl()}/admin/jobs/${r.id}`, "Open in admin")}`) }); };

  if (b.action === "message") {
    const body = String(b.message || "").trim().slice(0, 4000);
    if (!body) return bad("Write a message first.");
    await reqRef.collection("messages").add({ at: FieldValue.serverTimestamp(), from: "customer", authorName: r.contact.name, body, visibility: "customer" });
    await ping(`Customer message on ${r.ref}`, body);
    // The production person on the job hears it too (proof changes are often sent as messages).
    const os = await db().collection("orders").where("requestId", "==", r.id).limit(1).get();
    const prod = os.empty ? null : os.docs[0].data().assignedTo;
    if (prod && prod !== r.assignedTo) await notifyUser(prod, { title: `Customer message on ${r.ref}`, body, href: `/admin/jobs/${r.id}`, type: "request" });
    return json({ ok: true });
  }
  if (b.action === "accept_quote" || b.action === "reject_quote") {
    const qd = await db().collection("quotes").doc(String(b.quoteId || "")).get();
    const q = qd.data();
    if (!qd.exists || q.requestId !== r.id || q.status !== "sent") return bad("This quote is not open for a response.");
    if (q.validUntil && q.validUntil < now) return bad("This quote has expired. Please ask us for an updated quote.");
    const accepted = b.action === "accept_quote";
    await qd.ref.update({ status: accepted ? "accepted" : "rejected", respondedAt: FieldValue.serverTimestamp(), acceptedVia: "customer", acceptedBy: (await customerEmail()) || (r.assisted ? "tracking link (staff-recorded request)" : null) });
    await reqRef.update({ status: accepted ? "accepted" : "contacted", history: FieldValue.arrayUnion({ at: now, by: "customer", to: accepted ? "accepted" : "contacted", note: accepted ? `Quote v${q.version} accepted` : `Quote v${q.version} declined` }) });
    if (!accepted) {
      await ping(`Quote declined on ${r.ref}`, `${r.contact.name} declined quote v${q.version}.`);
      return json({ ok: true });
    }
    // Accepting places the order and raises the first bill at once, so the customer can pay straight away.
    const { invoice: inv, payUrl } = await billAccepted({ quote: { id: qd.id, ...q }, request: r, by: "customer" });
    await ping(
      `Quote accepted on ${r.ref}`,
      `${r.contact.name} accepted quote v${q.version}.${inv ? ` Order created and invoice ${inv.number} (${naira(inv.total)}) sent for payment.` : " Create the order and invoice."}`
    );
    return json({ ok: true, payUrl, amount: inv?.total ?? null, kind: inv?.kind ?? null });
  }
  if (b.action === "pay_in_full") {
    const s = await db().collection("invoices").where("number", "==", String(b.number || "")).limit(1).get();
    const inv = s.empty ? null : { id: s.docs[0].id, ...s.docs[0].data() };
    if (!inv || inv.requestId !== r.id) return bad("Invoice not found.", 404);
    let full;
    try {
      full = await switchToFull(inv.id);
    } catch (e) {
      return bad(e.message);
    }
    await ping(`Paying in full on ${r.ref}`, `${r.contact.name} chose to pay in full. Deposit invoice ${inv.number} was replaced by ${full.number} (${naira(full.total)}).`);
    return json({ ok: true, payUrl: `/invoice/${encodeURIComponent(full.number)}/pay?k=${trackKeyFor(r)}` });
  }
  if (b.action === "pay_balance") {
    const os = await db().collection("orders").where("requestId", "==", r.id).limit(1).get();
    const inv = os.empty ? null : await balanceToPay({ id: os.docs[0].id, ...os.docs[0].data() });
    if (!inv) return bad("There is nothing to pay online for this job right now. Try again in a minute, or message us.");
    return json({ ok: true, payUrl: `/invoice/${encodeURIComponent(inv.number)}/pay` });
  }
  if (b.action === "approve_proof" || b.action === "request_changes") {
    const os = await db().collection("orders").where("requestId", "==", r.id).limit(1).get();
    if (os.empty) return bad("No order found.");
    const o = { id: os.docs[0].id, ...os.docs[0].data() };
    if (o.status !== "proof_sent") return bad("There is no proof waiting for approval.");
    const ok = b.action === "approve_proof";
    const changes = String(b.message || "").trim().slice(0, 1000);
    if (!ok && !changes) return bad("Tell us what to change.");
    // Changes go into the chat, so every round of changes stays in one conversation.
    if (!ok)
      await reqRef.collection("messages").add({ at: FieldValue.serverTimestamp(), from: "customer", authorName: r.contact.name, body: `Changes to the proof: ${changes}`, visibility: "customer" });
    await moveOrder(o, ok ? "in_production" : "awaiting_specs", {
      by: "customer",
      note: ok ? "Proof approved. Production has started." : "Changes requested on the proof.",
      notify: false,
    });
    const note = ok ? "Proof approved by the client. The job is now in production." : `Changes requested: ${changes}`;
    if (o.assignedTo) await notifyUser(o.assignedTo, { title: `${ok ? "Proof approved" : "Changes requested"} on ${r.ref}`, body: note, href: `/admin/jobs/${r.id}`, type: "request" });
    await ping(`${ok ? "Proof approved" : "Changes requested"} on ${r.ref}`, note);
    return json({ ok: true });
  }
  if (b.action === "confirm_received") {
    const os = await db().collection("orders").where("requestId", "==", r.id).limit(1).get();
    if (os.empty) return bad("No order found.");
    const o = { id: os.docs[0].id, ...os.docs[0].data() };
    try {
      await closeJob(o, { by: "customer", how: "client" });
    } catch (e) {
      return bad(e.message);
    }
    return json({ ok: true });
  }
  return bad("Unknown action");
}
