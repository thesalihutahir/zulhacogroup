import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuardAny } from "@/lib/api";
import { audit } from "@/lib/audit";
import { refreshPublicSite } from "@/lib/site-cache";
import { getSettings } from "@/lib/settings";
import { DIVISION_IDS, quoteDivisions } from "@/lib/core/quote-divisions.js";
import { DIVISION_SHORT } from "@/lib/world";

export const dynamic = "force-dynamic";
const CAPS = ["settings:business", "settings:edit"];
const schema = z.object({ division: z.enum(DIVISION_IDS), on: z.boolean() });

const view = (settings) => {
  const on = quoteDivisions(settings);
  return { divisions: DIVISION_IDS.map((id) => ({ id, name: `Zulhaco ${DIVISION_SHORT[id]}`, on: on[id] })) };
};

/** The switches for the website and the app. */
export async function GET() {
  const g = await staffGuardAny(CAPS);
  if (g.error) return g.error;
  return json(view(await getSettings()));
}

/** Turn one division on or off on the customers' request form. */
export async function POST(req) {
  const g = await staffGuardAny(CAPS);
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Choose a division.");
  const { division, on } = p.data;
  const quoteOn = { ...quoteDivisions(await getSettings()), [division]: on };
  await db()
    .collection("settings")
    .doc("main")
    .set({ quoteDivisions: { [division]: on }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  refreshPublicSite("settings");
  await audit(g.staff, "settings.request_form", { id: "main" }, { division, on });
  return json({ ok: true, ...view({ quoteDivisions: quoteOn }) });
}
