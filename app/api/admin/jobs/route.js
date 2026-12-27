import { z } from "zod";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { DIVISION_CODES } from "@/lib/constants";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { startSale } from "@/lib/counter";
import { quoteItem } from "@/lib/quotes";
import { idempotent } from "@/lib/idempotency";

const schema = z.object({
  next: z.enum(["request", "quote", "pay"]),
  division: z.string().refine((d) => d in DIVISION_CODES),
  source: z.enum(["walk-in", "phone", "whatsapp", "website", "referral", "other"]).default("walk-in"),
  contact: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(30),
    email: z.string().trim().email().max(160).optional().or(z.literal("")),
    organisation: z.string().trim().max(160).optional().nullable(),
  }),
  items: z.array(quoteItem).max(40).default([]),
  summary: z.string().trim().max(140).optional(),
  deadline: z.string().max(40).optional().nullable(),
  notes: z.string().trim().max(3000).optional(),
  leadId: z.string().max(60).optional().nullable(),
});

/** A new job at the front desk: save it, send its price, or go straight to payment. */
async function handlePOST(req) {
  const p = schema.safeParse(await readJson(req));
  if (!p.success) {
    const at = p.error.issues[0]?.path.join(".") || "";
    return bad(
      at.startsWith("contact.phone")
        ? "Enter the customer's phone number."
        : at.startsWith("contact.email")
          ? "That email address does not look right."
          : at.startsWith("contact")
            ? "Enter the customer's name."
            : "Check what they need, how many and the price."
    );
  }
  const b = p.data;
  const g = await staffGuard("requests:create", b.division);
  if (g.error) return g.error;
  if (b.next !== "request" && !can(g.staff, "quotes:create", b.division))
    return bad("You can save this job, but someone who gives prices has to price it.", 403);
  if (b.next === "request" && !b.notes && !b.summary && !b.items.length) return bad("Say what they need.");
  let r;
  try {
    r = await startSale(b, g.staff, b.next);
  } catch (e) {
    return bad(e.message);
  }
  if (b.next !== "request") await audit(g.staff, "job.counter", { id: r.id, ref: r.ref }, { next: b.next });
  return json({ ok: true, ...r });
}

/** Safe to send twice (double taps, flaky networks): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "jobs.new");
