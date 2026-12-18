import { after } from "next/server";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { z } from "zod";
import { adminAuth, bucket, db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, siteUrl, sameOrigin } from "@/lib/api";
import { getJob } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { processPendingFor } from "@/lib/scan";
import { MAX_FILE_BYTES } from "@/lib/constants";
import { esc } from "@/lib/format";

export const maxDuration = 60;
const schema = z.object({ job: z.string().min(1).max(100), name: z.string().min(2).max(120), email: z.string().email().max(160), phone: z.string().min(7).max(30), cover: z.string().max(2000).optional().default(""), files: z.array(z.object({ path: z.string(), name: z.string().max(200) })).max(2).default([]), consent: z.literal(true), hp: z.string().max(0).optional(), openedAt: z.number().optional() });

export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "apply", 4, 30 * 60000)) return bad("Too many applications. Please try again later.", 429);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Please check the form and try again.");
  const b = p.data;
  if (b.openedAt && Date.now() - b.openedAt < 2500) return bad("Please try again.");
  const job = b.job === "general" ? { slug: "general", title: "General application", id: "general" } : await getJob(b.job);
  if (!job) return bad("This position is no longer open.");
  let uid = null;
  if (b.files.length) {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
    try { uid = (await adminAuth().verifyIdToken(tok)).uid; } catch { return bad("Upload session expired. Please attach your CV again.", 401); }
    for (const f of b.files) {
      const ext = f.name.split(".").pop().toLowerCase();
      if (!f.path.startsWith(`applications/${uid}/`) || !["pdf", "docx"].includes(ext)) return bad("Please attach your CV as a PDF or Word (.docx) file.");
      const [exists] = await bucket().file(f.path).exists(); if (!exists) return bad(`File not found: ${f.name}`);
      const [meta] = await bucket().file(f.path).getMetadata(); if (Number(meta.size) > MAX_FILE_BYTES) return bad(`File too large: ${f.name}`);
    }
  }
  const now = Date.now(), ref = db().collection("applications").doc();
  await ref.set({ jobId: job.id, jobSlug: job.slug, jobTitle: job.title, name: b.name, email: b.email.toLowerCase(), phone: b.phone, cover: b.cover, stage: "new", createdMs: now, createdAt: FieldValue.serverTimestamp(), notes: [], history: [{ at: now, by: "applicant", to: "new" }] });
  for (const f of b.files) await db().collection("files").add({ kind: "application", requestId: ref.id, ref: job.title, path: f.path, name: f.name, status: "pending", visibility: "internal", source: "applicant", uploadedBy: uid, attempts: 0, createdAt: FieldValue.serverTimestamp() });
  const s = await getSettings();
  await notifyCapability("hr:recruitment", null, { title: `New application: ${job.title}`, body: b.name, href: "/admin/recruitment", type: "request" });
  await sendEmail({ to: b.email, event: "application.received", subject: `We received your application: ${job.title}`, html: wrap("Application received", `<p>Hello ${esc(b.name)},</p><p>Thank you for applying for <strong>${esc(job.title)}</strong> at Zulhaco Group. We will contact you if we would like to take your application further.</p>`) });
  await sendEmail({ to: s.notifyEmails, event: "application.staff", subject: `New job application: ${job.title}`, html: wrap("New application", `<p>${esc(b.name)} applied for ${esc(job.title)}.</p>${button(`${siteUrl()}/admin/recruitment`, "Open recruitment")}`) });
  if (b.files.length) { try { after(() => processPendingFor(ref.id).catch((e) => console.error(e))); } catch {} }
  return json({ ok: true });
}
