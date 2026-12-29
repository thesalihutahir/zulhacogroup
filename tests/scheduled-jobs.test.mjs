import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JOBS, runJobs } from "../live/jobs.js";

test("Cloudflare is asked for exactly the times we have jobs for, and every job exists", () => {
  const text = fs.readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  const crons = JSON.parse(text.match(/"crons":\s*(\[[^\]]*\])/)[1]);
  assert.deepEqual(crons.sort(), Object.keys(JOBS).sort());
  for (const job of Object.values(JOBS).flat())
    assert.ok(fs.existsSync(new URL(`../app/api/cron/${job}/route.js`, import.meta.url)), job);
});

test("jobs carry the secret, one failing does not stop the next, and a failure is reported", async () => {
  const seen = [];
  const call = async (req) => {
    seen.push([new URL(req.url).pathname, req.headers.get("authorization")]);
    return new Response("{}", { status: seen.length === 1 ? 500 : 200 });
  };
  await assert.rejects(runJobs("*/5 * * * *", "s3cret", call), /sla \(500\)/);
  assert.deepEqual(seen, [
    ["/api/cron/sla", "Bearer s3cret"],
    ["/api/cron/scan", "Bearer s3cret"],
    ["/api/cron/mail", "Bearer s3cret"],
  ]);
  await runJobs("0 6 * * *", "s3cret", call);
  assert.equal(seen.at(-1)[0], "/api/cron/reminders");
  await assert.rejects(runJobs("1 2 3 4 5", "s3cret", call), /nothing is planned/);
});
