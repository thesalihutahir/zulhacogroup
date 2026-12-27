import { z } from "zod";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { DIVISION_CODES } from "@/lib/constants";
import { createStaffRequest } from "@/lib/requests";
import { idempotent } from "@/lib/idempotency";

const schema = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES),
  serviceSlug: z.string().max(100).optional().nullable(),
  serviceTitle: z.string().max(200).optional().nullable(),
  source: z.enum(["walk-in", "phone", "whatsapp", "website", "referral", "other"]).default("walk-in"),
  contact: z.object({
    name: z.string().min(2).max(120),
    phone: z.string().min(7).max(30),
    email: z.string().email().max(160).optional().or(z.literal("")),
    organisation: z.string().max(160).optional().nullable(),
  }),
  leadId: z.string().max(60).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  deadline: z.string().max(40).optional().nullable(),
  notes: z.string().min(2).max(3000),
});

// Staff record a request on behalf of a customer who came in, phoned or messaged.
async function handlePOST(req) {
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the customer and request details.");
  const g = await staffGuard("requests:create", p.data.division);
  if (g.error) return g.error;
  const r = await createStaffRequest(p.data, g.staff);
  return json({ ok: true, id: r.id, ref: r.ref });
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "requests.new");
