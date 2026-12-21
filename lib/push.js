import "server-only";
import crypto from "crypto";
import { db, FieldValue, fcmSend } from "./firebase-admin";
import { fcmMessage, fcmTokenGone, okFcmToken } from "./core/fcm.js";
import { sendPush } from "./core/webpush.js";
import site from "./site.json";

// Push notifications to phones and computers. Off until VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set.
// Subscriptions live in `pushSubs`, one per browser: staff by uid, clients by email. A send never throws.
// The Android admin app registers its Firebase Cloud Messaging token in `appTokens` (staff only); those
// are sent through FCM with the service account, so they need no VAPID keys.
export const pushOn = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY || "";
const vapid = () => ({
  publicKey: process.env.VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY,
  subject: `mailto:${site.company.email}`,
});
const idFor = (endpoint) => crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 40);
const okEndpoint = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && u.length < 1000;
  } catch {
    return false;
  }
};

export async function saveSubscription(sub, who) {
  if (!okEndpoint(sub?.endpoint) || !sub?.keys?.p256dh || !sub?.keys?.auth) throw new Error("Bad subscription.");
  await db()
    .collection("pushSubs")
    .doc(idFor(sub.endpoint))
    .set({
      endpoint: sub.endpoint,
      keys: { p256dh: String(sub.keys.p256dh).slice(0, 200), auth: String(sub.keys.auth).slice(0, 60) },
      uid: who.uid || null,
      email: who.email ? String(who.email).toLowerCase() : null,
      staff: !!who.staff,
      updatedAt: FieldValue.serverTimestamp(),
    });
}
export const removeSubscription = (endpoint) =>
  okEndpoint(endpoint) ? db().collection("pushSubs").doc(idFor(endpoint)).delete() : null;

async function sendAll(docs, msg) {
  if (!pushOn() || !docs.length) return;
  await Promise.all(
    docs.slice(0, 20).map(async (d) => {
      try {
        const status = await sendPush(d.data(), msg, vapid());
        if (status === 404 || status === 410) await d.ref.delete();
      } catch (e) {
        console.error("push failed", e.message);
      }
    })
  );
}
const message = ({ title, body = "", href = "/", tag, sound = "notify" }) => ({
  title: String(title).slice(0, 120),
  body: String(body).slice(0, 240),
  href,
  tag: tag || href,
  sound,
});

const tokenId = (t) => crypto.createHash("sha256").update(t).digest("hex").slice(0, 40);

/** The admin app on a phone: remember its FCM token for this staff member (moves it if the phone changed hands). */
export async function saveAppToken(token, uid) {
  if (!okFcmToken(token) || !uid) throw new Error("Bad device token.");
  await db().collection("appTokens").doc(tokenId(token)).set({ token, uid, updatedAt: FieldValue.serverTimestamp() });
}
export const removeAppToken = (token) =>
  okFcmToken(token) ? db().collection("appTokens").doc(tokenId(token)).delete() : null;

async function pushToApp(uid, payload) {
  try {
    const s = await db().collection("appTokens").where("uid", "==", uid).get();
    await Promise.all(
      s.docs.slice(0, 10).map(async (d) => {
        try {
          const r = await fcmSend(fcmMessage(d.data().token, payload));
          if (fcmTokenGone(r.status, r.body)) await d.ref.delete();
          else if (r.status >= 400) console.error("app push failed", r.status, r.body?.error?.message);
        } catch (e) {
          console.error("app push failed", e.message);
        }
      })
    );
  } catch (e) {
    console.error("pushToApp", e.message);
  }
}

/** To one staff member (every browser where they turned notifications on, and the admin app). */
export async function pushToStaff(uid, payload) {
  if (!uid) return;
  await pushToApp(uid, payload);
  if (!pushOn()) return;
  try {
    const s = await db().collection("pushSubs").where("uid", "==", uid).get();
    await sendAll(
      s.docs.filter((d) => d.data().staff),
      message(payload)
    );
  } catch (e) {
    console.error("pushToStaff", e.message);
  }
}
/** To a client, by the email on their account. */
export async function pushToCustomer(email, payload) {
  if (!pushOn() || !email) return;
  try {
    const s = await db().collection("pushSubs").where("email", "==", String(email).toLowerCase()).get();
    await sendAll(
      s.docs.filter((d) => !d.data().staff),
      message(payload)
    );
  } catch (e) {
    console.error("pushToCustomer", e.message);
  }
}
