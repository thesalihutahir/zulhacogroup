// One-time: create the first Super Admin. Run on your PC:
//   set FIREBASE_SERVICE_ACCOUNT_JSON (or GOOGLE_APPLICATION_CREDENTIALS) then:
//   npm run bootstrap-admin -- you@example.com "Full Name"
import { initializeApp, cert, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import crypto from "crypto";

const [email, name = "Admin"] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run bootstrap-admin -- email "Full Name"');
  process.exit(1);
}
const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
const cred = raw
  ? cert(JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString()))
  : applicationDefault();
initializeApp({ credential: cred });
const auth = getAuth(),
  db = getFirestore();
let user;
try {
  user = await auth.getUserByEmail(email);
} catch {
  user = await auth.createUser({ email, displayName: name, password: crypto.randomBytes(18).toString("base64url") });
}
await auth.setCustomUserClaims(user.uid, { staff: true });
await db
  .collection("staff")
  .doc(user.uid)
  .set(
    { email: email.toLowerCase(), name, assignments: [{ roleId: "super_admin", divisions: ["*"] }], active: true },
    { merge: true }
  );
console.log("Super Admin ready:", email);
console.log("Set your password with this link:\n" + (await auth.generatePasswordResetLink(email)));
