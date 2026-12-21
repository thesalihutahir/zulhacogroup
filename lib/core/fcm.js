// Firebase Cloud Messaging (HTTP v1) message shapes for the Android admin app. Pure: no network.
// The app makes two notification channels with the Zulhaco sounds: "zulhaco" for everyday news and
// "zulhaco_money" for money coming in (the website's "payment" sound). Channel ids match sound file names.

export const FCM_CHANNELS = { notify: "zulhaco", payment: "zulhaco_money" };

/** A device token from the app looks like this: long, no spaces, URL-safe characters and a colon. */
export const okFcmToken = (t) => typeof t === "string" && t.length >= 20 && t.length <= 4096 && /^[\w:.-]+$/.test(t);

/** The body for POST https://fcm.googleapis.com/v1/projects/{project}/messages:send */
export function fcmMessage(token, { title, body = "", href = "/admin", tag, sound = "notify" } = {}) {
  const ch = FCM_CHANNELS[sound] || FCM_CHANNELS.notify;
  const t = String(title || "Zulhaco").slice(0, 120),
    b = String(body).slice(0, 240),
    h = String(href || "/admin").slice(0, 500);
  return {
    message: {
      token,
      notification: { title: t, body: b },
      data: { href: h },
      android: {
        priority: "high",
        notification: { channel_id: ch, sound: ch, tag: String(tag || h).slice(0, 120) },
      },
    },
  };
}

/** True when FCM says the token will never work again, so it should be forgotten. */
export function fcmTokenGone(status, body) {
  if (status === 404) return true;
  const code = body?.error?.details?.find?.((d) => d?.errorCode)?.errorCode || body?.error?.status;
  return (
    code === "UNREGISTERED" ||
    (status === 400 && code === "INVALID_ARGUMENT" && /token/i.test(body?.error?.message || ""))
  );
}
