import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, sameOrigin } from "@/lib/api";
import { validateLead } from "@/lib/core/lead.js";
import { notifyCapability } from "@/lib/notify";

// "Call me back": a visitor leaves a name, number and one line. Staff turn it into a request from the admin.
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "callback", 3, 10 * 60000)) return bad("You've already sent a few requests. We'll be in touch soon.", 429);
  const v = validateLead(await readJson(req));
  if (v.spam) return json({ ok: true }); // say nothing useful to bots
  if (!v.ok) return bad(v.error);
  const lead = v.value, now = Date.now();
  const doc = await db().collection("leads").add({ ...lead, status: "new", createdAt: FieldValue.serverTimestamp(), createdMs: now });
  const division = lead.division === "group" ? null : lead.division;
  const how = lead.contactBy === "whatsapp" ? "WhatsApp" : "a call";
  const title = `Call back ${lead.name} (${how})`;
  await notifyCapability("requests:create", division, { title, body: `${lead.phone}. ${lead.need}`, href: "/admin/jobs#callbacks", type: "request" });
  return json({ ok: true, id: doc.id });
}
