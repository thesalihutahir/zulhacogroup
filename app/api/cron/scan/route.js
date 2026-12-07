import { db } from "@/lib/firebase-admin";
import { json, bad } from "@/lib/api";
import { processFile } from "@/lib/scan";

export const maxDuration = 60;
// Retries scanning for files still pending (e.g. the upload finished but the scan did not).
export async function GET(req) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return bad("Unauthorized", 401);
  const s = await db().collection("files").where("status", "==", "pending").limit(10).get();
  const out = {};
  for (const d of s.docs) { if ((d.data().attempts || 0) < 20) out[d.id] = await processFile(d.id); }
  await db().collection("system").doc("health").set({ scan: { at: Date.now(), count: s.size } }, { merge: true }).catch(() => {});
  return json({ processed: out });
}
