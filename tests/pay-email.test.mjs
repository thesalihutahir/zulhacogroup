import test from "node:test";
import assert from "node:assert/strict";
import { safePaystackEmail } from "../lib/core/pay-email.js";

test("test-domain emails are swapped for a tagged company inbox; real ones are kept", () => {
  assert.equal(safePaystackEmail("client@zulhaco.test", "team@gmail.com"), "team+client@gmail.com");
  assert.equal(safePaystackEmail("a.b@x.example", "team@gmail.com"), "team+ab@gmail.com");
  assert.equal(safePaystackEmail("ada@gmail.com", "team@gmail.com"), "ada@gmail.com");
  assert.equal(safePaystackEmail("ada@company.com.ng", "team@gmail.com"), "ada@company.com.ng");
});
