import { after } from "next/server";
import { z } from "zod";
import { adminAuth, bucket, db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, newSalt, trackUrl, siteUrl, sameOrigin } from "@/lib/api";
import { getSession } from "@/lib/session";
import { nextRef } from "@/lib/refs";
import { getSettings } from "@/lib/settings";
import { getDivision } from "@/lib/content";
import { sendEmail, wrap, button } from "@/lib/email";
import { processPendingFor } from "@/lib/scan";
import { MAX_FILES, MAX_FILE_BYTES, ALLOWED_EXT, DIVISION_CODES } from "@/lib/constants";
import { esc } from "@/lib/format";
import { audit } from "@/lib/audit";
import { notifyCapability } from "@/lib/notify";
import { assignSales } from "@/lib/jobs";

export const maxDuration = 60;

const schema = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES),
  serviceSlug: z.string().max(100).optional().nullable(),
  serviceTitle: z.string().max(200).optional().nullable(),
  answers: z.record(z.string(), z.string().max(2000)).default({}),
  artworkStatus: z.string().max(40).optional().nullable(),
  deadline: z.string().max(40).optional().nullable(),
  delivery: z.enum(["delivery", "collection"]).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  contact: z.object({
    name: z.string().min(2).max(120),
    organisation: z.string().max(160).optional().nullable(),
    phone: z.string().min(7).max(30),
    email: z.string().max(160).optional(),
  }),
  files: z
    .array(z.object({ path: z.string(), name: z.string().max(200) }))
    .max(MAX_FILES)
    .default([]),
  consent: z.literal(true),
  marketingOptIn: z.boolean().optional(),
  hp: z.string().max(0).optional(), // honeypot
  openedAt: z.number().optional(),
  attribution: z
    .object({
      source: z.string().max(60),
      medium: z.string().max(40),
      campaign: z.string().max(60),
      code: z.string().max(40),
      landing: z.string().max(100),
    })
    .partial()
    .optional()
    .nullable(),
});

export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "request", 8, 10 * 60000)) return bad("Too many requests. Please try again later.", 429);
  // Quote requests need a customer account, so every request, quote and order is tied to a verified person.
  // (Walk-in, phone and WhatsApp customers are recorded by staff in the admin instead.)
  const sess = await getSession();
  if (!sess || sess.staff === true || !sess.email)
    return bad("Please sign in or create your account to request a quote.", 401);
  const raw = await readJson(req);
  const p = schema.safeParse(raw);
  if (!p.success) return bad("Please check the form: " + p.error.issues.map((i) => i.path.join(".")).join(", "));
  const b = p.data;
  if (b.openedAt && Date.now() - b.openedAt < 2500) return bad("Please try again.");

  // Verify uploads belong to this (possibly anonymous) uploader.
  let uid = null;
  if (b.files.length) {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
    try {
      const t = await adminAuth().verifyIdToken(tok);
      if (String(t.email || "").toLowerCase() !== String(sess.email).toLowerCase())
        return bad("Please sign in again to attach files.", 401);
      uid = t.uid;
    } catch {
      return bad("Upload session expired. Please re-attach your files.", 401);
    }
    for (const f of b.files) {
      const ext = f.name.split(".").pop().toLowerCase();
      if (!f.path.startsWith(`quarantine/${uid}/`) || !ALLOWED_EXT.includes(ext)) return bad("Invalid file reference");
      const [exists] = await bucket().file(f.path).exists();
      if (!exists) return bad(`File not found: ${f.name}`);
      const [meta] = await bucket().file(f.path).getMetadata();
      if (Number(meta.size) > MAX_FILE_BYTES) return bad(`File too large: ${f.name}`);
    }
  }

  const settings = await getSettings();
  const email = String(sess.email).toLowerCase(); // always the account's own, verified email
  const ref = await nextRef(b.division);
  const salt = newSalt();
  const now = Date.now();
  const rq = db().collection("requests").doc();
  const label = b.division === "group" ? "Zulhaco Group" : getDivision(b.division)?.name || b.division;

  await rq.set({
    ref,
    division: b.division,
    divisionLabel: label,
    serviceSlug: b.serviceSlug || null,
    serviceTitle: b.serviceTitle || null,
    answers: b.answers,
    artworkStatus: b.artworkStatus || null,
    deadline: b.deadline || null,
    delivery: b.delivery || null,
    city: b.city || null,
    contact: { name: b.contact.name, organisation: b.contact.organisation || null, phone: b.contact.phone, email },
    customerEmail: email,
    customerUid: sess.uid || null,
    source: "online",
    assisted: false,
    salt,
    attribution: b.attribution || null,
    status: "new",
    assignedTo: null,
    assignedName: null,
    createdAt: FieldValue.serverTimestamp(),
    createdMs: now,
    firstResponseAt: null,
    sla: { warned: false, overdue: false },
    history: [{ at: now, by: "customer", to: "new", note: "Request submitted" }],
  });
  const custId = email.replace(/\//g, "_");
  await db()
    .collection("customers")
    .doc(custId)
    .set(
      {
        email,
        name: b.contact.name,
        phone: b.contact.phone,
        organisation: b.contact.organisation || null,
        city: b.city || null,
        lastRequestAt: FieldValue.serverTimestamp(),
        ...(b.marketingOptIn
          ? { "prefs.marketing": true, "prefs.marketingConsentAt": now, "prefs.marketingConsentSource": "request-form" }
          : {}),
      },
      { merge: true }
    );
  for (const f of b.files) {
    await db().collection("files").add({
      requestId: rq.id,
      ref,
      path: f.path,
      name: f.name,
      status: "pending",
      visibility: "internal",
      source: "customer",
      uploadedBy: uid,
      attempts: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  await audit(null, "request.created", { id: rq.id, ref }, { division: b.division });

  const inbox = [...new Set([settings.divisionEmails?.[b.division], ...(settings.notifyEmails || [])].filter(Boolean))];
  const hoursNote = `We respond within ${settings.responseTargetMinutes} minutes during working hours (${(settings.hoursText || []).join("; ")}).`;
  await sendEmail({
    to: email,
    event: "request.confirmation",
    subject: `We received your request ${ref}`,
    html: wrap(
      "We received your request",
      `<p>Hello ${esc(b.contact.name)},</p><p>Your reference number is <strong>${ref}</strong>. ${esc(hoursNote)}</p>${button(trackUrl({ ref, customerEmail: email, salt }), "See your request")}`
    ),
  });
  // The request goes straight to the Sales person with the fewest open requests; if the division has no Sales
  // person yet, everyone who works its requests is told instead.
  const owner = await assignSales({ id: rq.id, ref, division: b.division, contact: b.contact });
  if (!owner)
    await notifyCapability("requests:edit", b.division, {
      title: `New request ${ref}`,
      body: `${b.contact.name} · ${label}`,
      href: `/admin/requests/${rq.id}`,
      type: "request",
    });
  await sendEmail({
    to: inbox,
    event: "request.staff",
    subject: `New request ${ref} (${label})`,
    html: wrap(
      "New request",
      `<p><strong>${esc(ref)}</strong> · ${esc(label)}<br>${esc(b.contact.name)} · ${esc(b.contact.phone)}</p>${button(`${siteUrl()}/admin/requests/${rq.id}`, "Open in admin")}`
    ),
  });

  // Scan in the background where supported; the scheduled /api/cron/scan job is the safety net.
  if (b.files.length) {
    try {
      after(() => processPendingFor(rq.id).catch((e) => console.error(e)));
    } catch {}
  }
  return json({ ok: true, ref, trackUrl: trackUrl({ ref, customerEmail: email, salt }) });
}
