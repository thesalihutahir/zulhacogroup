// Optional: writes default settings so the admin Settings page starts with your confirmed values.
//   npm run seed
import { initializeApp, cert, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";

const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
initializeApp({
  credential: raw
    ? cert(JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString()))
    : applicationDefault(),
});
const site = JSON.parse(readFileSync(new URL("../lib/site.json", import.meta.url)));
const db = getFirestore();
const win = [540, 1020];
await db
  .collection("settings")
  .doc("main")
  .set(
    {
      phones: site.company.phones,
      email: site.company.email,
      address: site.company.address,
      whatsapp: site.company.phones[0],
      hoursText: site.company.hours,
      schedule: { 0: null, 1: win, 2: win, 3: win, 4: win, 5: [540, 750], 6: win },
      notifyEmails: [site.company.email],
      divisionEmails: {},
      quoteTier1Limit: 50000000,
      allowSelfApproval: false,
      donationsEnabled: false,
      responseTargetMinutes: 30,
      warnAfterMinutes: 15,
      social: {},
    },
    { merge: true }
  );
console.log("Settings seeded.");
