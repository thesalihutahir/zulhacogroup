import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest } from "@/lib/api";
import { REQUEST_STATUS } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { notifyUser } from "@/lib/notify";
import { sendChat } from "@/lib/chat";
import { idempotent } from "@/lib/idempotency";
import { can as coreCan, normalizeStaff } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";

async function handlePOST(req, { params }) {
  const { id } = await params;
  const r = await loadRequest(id);
  if (!r) return bad("Not found", 404);
  const b = await readJson(req),
    now = Date.now();
  let g = await staffGuard("requests:edit", r.division);
  // Production may chat with the client and leave notes on jobs they work on.
  if (g.error && (b?.action === "note" || b?.action === "message")) {
    const g2 = await staffGuard("orders:edit", r.division);
    if (!g2.error) g = g2;
  }
  if (g.error) return g.error;
  const staff = g.staff;
  const ref = db().collection("requests").doc(id);
  const firstResponse = r.firstResponseAt
    ? {}
    : { firstResponseAt: FieldValue.serverTimestamp(), firstResponseMs: now };

  if (b?.action === "assign") {
    let name = null,
      mail = null;
    if (b.uid) {
      const s = await db().collection("staff").doc(String(b.uid)).get();
      if (!s.exists || s.data().active === false) return bad("That staff member is not available");
      if (!coreCan(normalizeStaff(s.id, s.data(), protectedUid()), "requests:edit", r.division, staff.map))
        return bad("That person does not work on this division's requests.");
      name = s.data().name || s.data().email;
      mail = s.data().email;
    }
    await ref.update({
      assignedTo: b.uid || null,
      assignedName: name,
      assignedEmail: mail,
      history: FieldValue.arrayUnion({
        at: now,
        by: staff.name || staff.email,
        note: name ? `Assigned to ${name}` : "Unassigned",
      }),
    });
    if (b.uid && b.uid !== staff.uid)
      await notifyUser(b.uid, {
        title: `Request ${r.ref} was assigned to you`,
        body: r.contact?.name || "",
        href: `/admin/jobs/${id}`,
        type: "request",
      });
    await audit(staff, "request.assign", { id, ref: r.ref }, { to: name });
    return json({ ok: true });
  }
  if (b?.action === "status") {
    if (!(b.status in REQUEST_STATUS)) return bad("Invalid status");
    const extra = b.status === "contacted" ? firstResponse : {};
    await ref.update({
      status: b.status,
      ...extra,
      history: FieldValue.arrayUnion({
        at: now,
        by: staff.name || staff.email,
        from: r.status,
        to: b.status,
        note: String(b.note || "").slice(0, 500),
      }),
    });
    await audit(staff, "request.status", { id, ref: r.ref }, { from: r.status, to: b.status });
    return json({ ok: true });
  }
  if (b?.action === "note" || b?.action === "message") {
    try {
      await sendChat(
        { request: r, side: "staff", name: staff.name || staff.email, staff },
        { body: b.body, internal: b.action === "note" }
      );
    } catch (e) {
      return bad(e.message);
    }
    return json({ ok: true });
  }
  return bad("Unknown action");
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "requests.update");
