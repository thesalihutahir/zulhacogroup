import { after } from "next/server";
import { z } from "zod";
import { bucket, db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, newSalt, trackUrl, siteUrl, sameOrigin } from "@/lib/api";
import { getCustomer, getStaffSession } from "@/lib/session";
import { nextRef } from "@/lib/refs";
import { getSettings } from "@/lib/settings";
import { getDivision } from "@/lib/content";
import { sendEmail, wrap, button } from "@/lib/email";
import { processPendingFor } from "@/lib/scan";
import { MAX_FILES, MAX_FILE_BYTES, ALLOWED_EXT, DIVISION_CODES } from "@/lib/constants";
import { esc } from "@/lib/format";
import { customerId } from "@/lib/customers";
import { audit } from "@/lib/audit";
import { notifyCapability } from "@/lib/notify";
import { assignSales } from "@/lib/jobs";
import { passOk } from "@/lib/upload-pass";
import { takesRequests } from "@/lib/core/quote-divisions.js";

export const maxDuration = 60;

const schema = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES),
  serviceSlug: z.string().max(100).optional().nullable(),
  serviceTitle: z.string().max(200).optional().nullable(),
  summary: z.string().max(140).optional().nullable(), // "200 wedding cards": the job's name until it is priced
  priceItemId: z.string().max(100).optional().nullable(),
  answers: z.record(z.string(), z.string().max(2000)).default({}),
  artworkStatus: z.string().max(40).optional().nullable(),
  deadline: z.string().max(40).optional().nullable(),
  delivery: z.enum(["delivery", "collection"]).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  contact: z.object({
    name: z.string().min(2).max(120),
    organisation: z.string().max(160).optional().nullable(),
    phone: z.string().min(7).max(30),
    email: z.string().trim().toLowerCase().max(160).email().optional().nullable(),
  }),
  files: z
    .array(z.object({ path: z.string().max(400), name: z.string().max(200), pass: z.string().max(200) }))
    .max(MAX_FILES)
    .default([]),
  consent: z.literal(true),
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
  // Anyone can ask (approved 27 Dec 2026): a signed-in customer, or a visitor who leaves an email address. Seeing the
  // job, accepting the price and paying from the account still need that address to be proved by signing in.
  const sess = await getCustomer();
  if (!sess && (await getStaffSession()))
    return bad("You are signed in as staff. Record the customer's job in the admin.", 403);
  const own = sess?.email ? String(sess.email).toLowerCase() : null;
  if (!own && (await limited(req, "request-guest", 6, 10 * 60000)))
    return bad("Too many requests. Sign in, or try again later.", 429);
  const raw = await readJson(req);
  const p = schema.safeParse(raw);
  if (!p.success) return bad("Please check the form: " + p.error.issues.map((i) => i.path.join(".")).join(", "));
  const b = p.data;
  if (b.openedAt && Date.now() - b.openedAt < 2500) return bad("Please try again.");

  const email = own || b.contact.email;
  if (!email) return bad("Enter your email address so we can reply.");
  const settings = await getSettings();
  if (!takesRequests(settings, b.division))
    return bad("This division is not taking requests right now. Please contact us and we will help.", 409);

  // Each file must be one this form uploaded (its pass says so), and really be there.
  for (const f of b.files) {
    const ext = f.name.split(".").pop().toLowerCase();
    if (!f.path.startsWith("quarantine/form/") || !passOk(f.path, f.pass) || !ALLOWED_EXT.includes(ext))
      return bad(`Add ${f.name} again, then send.`);
    const file = bucket().file(f.path);
    if (!(await file.exists())[0]) return bad(`${f.name} did not finish uploading. Add it again.`);
    if (Number((await file.getMetadata())[0].size) > MAX_FILE_BYTES) return bad(`${f.name} is larger than 25 MB.`);
  }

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
    summary: b.summary || null,
    priceItemId: b.priceItemId || null,
    answers: b.answers,
    artworkStatus: b.artworkStatus || null,
    deadline: b.deadline || null,
    delivery: b.delivery || null,
    city: b.city || null,
    contact: { name: b.contact.name, organisation: b.contact.organisation || null, phone: b.contact.phone, email },
    customerEmail: email,
    customerUid: own ? sess.uid || null : null,
    customerEmailVerified: !!own,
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
    history: [{ at: now, by: "customer", to: "new", note: own ? "Request submitted" : "Request submitted without signing in" }],
  });
  // The customer's record. A visitor's typed details start a new one but never change one that exists: only its owner,
  // signed in, may do that.
  const cust = db().collection("customers").doc(customerId(email)),
    known = own ? null : (await cust.get()).exists;
  await cust.set(
    {
      lastRequestAt: FieldValue.serverTimestamp(),
      ...(known
        ? {}
        : {
            email,
            name: b.contact.name,
            phone: b.contact.phone,
            // Asked for only on some forms, so leaving them out never clears what is saved.
            ...(b.contact.organisation ? { organisation: b.contact.organisation } : {}),
            ...(b.city ? { city: b.city } : {}),
          }),
      ...(known === false ? { createdAt: FieldValue.serverTimestamp() } : {}),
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
      uploadedBy: own ? sess.uid || null : null,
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
      body: `${b.contact.name}: ${b.summary || label}`,
      href: `/admin/jobs/${rq.id}`,
      type: "request",
    });
  await sendEmail({
    to: inbox,
    event: "request.staff",
    subject: `New request ${ref} (${label})`,
    html: wrap(
      "New request",
      `<p><strong>${esc(ref)}</strong> · ${esc(label)}<br>${esc(b.contact.name)} · ${esc(b.contact.phone)}</p>${button(`${siteUrl()}/admin/jobs/${rq.id}`, "Open in admin")}`
    ),
  });

  // Scan in the background where supported; the scheduled /api/cron/scan job is the safety net.
  if (b.files.length) {
    try {
      after(() => processPendingFor(rq.id).catch((e) => console.error(e)));
    } catch {}
  }
  return json({ ok: true, ref, email, signedIn: !!own, trackUrl: trackUrl({ ref, customerEmail: email, salt }) });
}
