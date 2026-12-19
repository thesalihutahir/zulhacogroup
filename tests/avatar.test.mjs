import { test } from "node:test";
import assert from "node:assert/strict";
import { imageType, photoOf } from "../lib/core/avatar.js";

test("image type comes from the file's bytes, not its name", () => {
  assert.equal(imageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), "image/jpeg");
  assert.equal(imageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0])), "image/png");
  assert.equal(imageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  assert.equal(imageType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
});
test("own upload wins over the Google photo", () => {
  assert.equal(
    photoOf({ photo: "/api/avatar/a?v=1", googlePhoto: "https://lh3.googleusercontent.com/x" }),
    "/api/avatar/a?v=1"
  );
  assert.equal(
    photoOf({ photo: null, googlePhoto: "https://lh3.googleusercontent.com/x" }),
    "https://lh3.googleusercontent.com/x"
  );
  assert.equal(photoOf({}), null);
});
