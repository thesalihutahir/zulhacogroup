import { test } from "node:test";
import assert from "node:assert/strict";
import { fcmMessage, fcmTokenGone, okFcmToken, FCM_CHANNELS } from "../lib/core/fcm.js";

const T = "dGVzdC10b2tlbi0xMjM0NTY3ODkw:APA91bH-abc_def";

test("FCM message carries the link and the right sound channel", () => {
  const m = fcmMessage(T, { title: "New request", body: "ZP-0042", href: "/admin/requests/abc" }).message;
  assert.equal(m.token, T);
  assert.deepEqual(m.notification, { title: "New request", body: "ZP-0042" });
  assert.equal(m.data.href, "/admin/requests/abc");
  assert.equal(m.android.notification.channel_id, FCM_CHANNELS.notify);
  assert.equal(m.android.notification.sound, FCM_CHANNELS.notify);
  const money = fcmMessage(T, { title: "Payment received", sound: "payment" }).message;
  assert.equal(money.android.notification.channel_id, "zulhaco_money");
  assert.equal(fcmMessage(T, { title: "x", sound: "weird" }).message.android.notification.channel_id, "zulhaco");
});

test("FCM message trims long text", () => {
  const m = fcmMessage(T, { title: "t".repeat(300), body: "b".repeat(600) }).message;
  assert.equal(m.notification.title.length, 120);
  assert.equal(m.notification.body.length, 240);
});

test("device tokens are checked", () => {
  assert.equal(okFcmToken(T), true);
  assert.equal(okFcmToken("short"), false);
  assert.equal(okFcmToken("has space in it and is long enough"), false);
  assert.equal(okFcmToken(null), false);
});

test("dead tokens are recognised", () => {
  assert.equal(fcmTokenGone(404, {}), true);
  assert.equal(
    fcmTokenGone(400, { error: { status: "INVALID_ARGUMENT", details: [{ errorCode: "UNREGISTERED" }] } }),
    true
  );
  assert.equal(
    fcmTokenGone(400, {
      error: { status: "INVALID_ARGUMENT", message: "The registration token is not a valid FCM registration token" },
    }),
    true
  );
  assert.equal(fcmTokenGone(500, { error: { status: "INTERNAL" } }), false);
  assert.equal(fcmTokenGone(200, {}), false);
});
