import "server-only";
import { db, ser, firebaseReady } from "./firebase-admin";
import site from "./site.json";
import { DEFAULT_THRESHOLD } from "./constants";
import { DEFAULT_SCHEDULE } from "./hours";

export const DEFAULT_SETTINGS = {
  phones: site.company.phones, email: site.company.email, address: site.company.address, hoursText: site.company.hours,
  schedule: DEFAULT_SCHEDULE, notifyEmails: [site.company.email], divisionEmails: {},
  quoteThreshold: DEFAULT_THRESHOLD, allowSelfApproval: false, donationsEnabled: false,
  responseTargetMinutes: 30, warnAfterMinutes: 15, whatsapp: site.company.phones[0],
  social: {},
};
export async function getSettings() {
  if (!firebaseReady()) return DEFAULT_SETTINGS;
  try {
    const d = await db().collection("settings").doc("main").get();
    return d.exists ? { ...DEFAULT_SETTINGS, ...ser(d.data()) } : DEFAULT_SETTINGS;
  } catch { return DEFAULT_SETTINGS; }
}
