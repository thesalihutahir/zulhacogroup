import "server-only";
import crypto from "crypto";
import { db } from "./firebase-admin";
import { can } from "./rbac";
import { whenOf } from "./core/money-view.js";

// A test (30 Dec 2026): does Moniepoint tell us about ordinary bank transfers? Alerts are only written down here.
// Nothing reads them to mark an invoice paid or to touch the books. They are real bank records, so "Clear test
// data" leaves them alone.
const alerts = () => db().collection("moniepointAlerts");

/** Keeps one alert exactly as it came. Returns false when we already had it. */
export async function keepAlert({ id, timestamp, raw, body }) {
  const doc = alerts().doc(crypto.createHash("sha256").update(String(id)).digest("hex"));
  if ((await doc.get()).exists) return false;
  await doc.set({
    webhookId: String(id),
    sentAt: String(timestamp),
    type: String(body?.eventType || ""),
    raw,
    receivedMs: Date.now(),
  });
  return true;
}

const pretty = (raw) => {
  try {
    const b = JSON.parse(raw);
    // Moniepoint sends metaData as text with JSON inside it.
    if (typeof b?.data?.metaData === "string")
      try {
        b.data.metaData = JSON.parse(b.data.metaData);
      } catch {}
    return JSON.stringify(b, null, 2);
  } catch {
    return raw;
  }
};

/** The newest alerts, for people who match the bank. null: may not. */
export async function loadAlerts(staff) {
  if (!can(staff, "finance:reconcile")) return null;
  const s = await alerts().orderBy("receivedMs", "desc").limit(50).get();
  return {
    ready: !!String(process.env.MONIEPOINT_WEBHOOK_SECRET || "").trim(),
    rows: s.docs.map((d) => {
      const a = d.data();
      return { id: d.id, type: a.type || "No type given", when: whenOf(a.receivedMs), text: pretty(a.raw) };
    }),
  };
}
