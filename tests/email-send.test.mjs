import test from "node:test";
import assert from "node:assert/strict";
import { plainText, sendEach, sender } from "../lib/core/email-send.js";

test("the plain copy of an email keeps the words, the links and the breaks", () => {
  const t = plainText(
    '<div><h2>Your quote</h2><p>Total: <strong>₦5,000</strong><br>Musa &amp; Sons</p><p><a href="https://x.com/a?b=1&amp;c=2" style="x">Accept it</a></p></div>'
  );
  assert.equal(t, "Your quote\n\nTotal: ₦5,000\nMusa & Sons\n\nAccept it: https://x.com/a?b=1&c=2");
});

test("the sender is read from its usual written form", () => {
  assert.deepEqual(sender("Zulhaco Group <contact@zulhacogroup.com>"), {
    email: "contact@zulhacogroup.com",
    name: "Zulhaco Group",
  });
  assert.equal(sender("contact@zulhacogroup.com"), "contact@zulhacogroup.com");
});

test("one refused address does not stop the others, and is reported", async () => {
  const got = [];
  const post = async (to) => {
    if (to === "no@x.com") throw Object.assign(new Error("refused"), { code: "E_RECIPIENT_PLAN_RESTRICTED" });
    got.push(to);
  };
  assert.equal(await sendEach(["a@x.com"], post), "sent");
  assert.equal(await sendEach(["no@x.com", "b@x.com"], post), "failed for 1 of 2: E_RECIPIENT_PLAN_RESTRICTED");
  assert.equal(await sendEach(["no@x.com"], post), "failed: E_RECIPIENT_PLAN_RESTRICTED");
  assert.deepEqual(got, ["a@x.com", "b@x.com"]);
});
