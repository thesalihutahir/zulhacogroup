import { db, FieldValue } from "@/lib/firebase-admin";
import { getCustomer } from "@/lib/session";
import { json, bad, siteUrl, limited, sameOrigin } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { notifyCapability } from "@/lib/notify";
import { sendEmail, wrap, button } from "@/lib/email";
import { esc } from "@/lib/format";

// Customers ask for their data to be erased. A person reviews it (some records, like invoices, must be kept by law).
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "erase", 3, 60 * 60000)) return bad("Too many requests.", 429);
  const s = await getCustomer();
  if (!s || s.staff === true || !s.email) return bad("Not signed in", 401);
  const email = s.email.toLowerCase(),
    open = await db().collection("privacyRequests").where("email", "==", email).limit(10).get();
  if (open.docs.some((d) => d.data().status === "open"))
    return json({ ok: true, message: "We already have your request and will be in touch." });
  await db()
    .collection("privacyRequests")
    .add({ email, type: "erase", status: "open", createdAt: FieldValue.serverTimestamp(), createdMs: Date.now() });
  const settings = await getSettings();
  await notifyCapability("customers:privacy", null, {
    title: "Data erasure request",
    body: email,
    href: "/admin/privacy",
    type: "approval",
  });
  await sendEmail({
    to: settings.notifyEmails,
    event: "privacy.request",
    subject: "A customer asked for their data to be erased",
    html: wrap(
      "Data erasure request",
      `<p>${esc(email)} asked for their personal data to be erased.</p>${button(`${siteUrl()}/admin/privacy`, "Review the request")}`
    ),
  });
  await sendEmail({
    to: email,
    event: "privacy.ack",
    subject: "We received your request",
    html: wrap(
      "Request received",
      "<p>We have received your request to erase your personal data. We will confirm once it is done. Some records, such as invoices, must be kept for accounting and legal reasons.</p>"
    ),
  });
  return json({ ok: true, message: "Request sent. We will confirm by email." });
}
