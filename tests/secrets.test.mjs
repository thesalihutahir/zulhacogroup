import { test } from "node:test";
import assert from "node:assert/strict";
import { requireSecret } from "../lib/core/secrets.js";

const long = "x".repeat(40);
test("production refuses a missing or short secret instead of using a public fallback", () => {
  assert.throws(() => requireSecret("SESSION_SECRET", { NODE_ENV: "production" }), /SESSION_SECRET is missing/);
  assert.throws(() => requireSecret("LINK_SECRET", { NODE_ENV: "production", LINK_SECRET: "short" }), /LINK_SECRET/);
  assert.equal(requireSecret("SESSION_SECRET", { NODE_ENV: "production", SESSION_SECRET: long }), long);
});
test("secrets never stand in for each other, and development gets a dev value", () => {
  assert.throws(() =>
    requireSecret("SESSION_SECRET", { NODE_ENV: "production", LINK_SECRET: long, CRON_SECRET: long })
  );
  assert.equal(requireSecret("SESSION_SECRET", {}), "dev-only-session-secret");
  assert.equal(
    requireSecret("SESSION_SECRET", { NODE_ENV: "production", NEXT_PHASE: "phase-production-build" }),
    "dev-only-session-secret"
  );
});
