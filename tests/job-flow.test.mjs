import { test } from "node:test";
import assert from "node:assert/strict";
import { jobStep, leastBusy, owedOn, STEP_IDS } from "../lib/core/job-flow.js";

test("job steps follow the request, payment, proof and handover", () => {
  assert.equal(jobStep({ status: "new" }, null).step, "request");
  assert.equal(jobStep({ status: "quoted" }, null).step, "quote");
  assert.ok(jobStep({ status: "lost" }, null).stopped);
  assert.equal(jobStep({}, { status: "confirmed", paid: 0 }).step, "payment");
  assert.equal(jobStep({}, { status: "confirmed", paid: 500 }).step, "design"); // old jobs never moved by hand
  assert.equal(jobStep({}, { status: "proof_sent" }).step, "design");
  assert.equal(jobStep({}, { status: "in_production" }).step, "production");
  assert.equal(jobStep({}, { status: "quality_check" }).step, "production");
  assert.equal(jobStep({}, { status: "delivered" }).step, "ready");
  const done = jobStep({}, { status: "completed" });
  assert.equal(done.step, "done");
  assert.equal(done.index, STEP_IDS.length - 1);
});
test("on hold keeps the step the job had reached", () => {
  const o = { status: "on_hold", history: [{ to: "confirmed" }, { to: "in_production" }, { to: "on_hold" }] };
  const s = jobStep({}, o);
  assert.equal(s.step, "production");
  assert.ok(s.held);
});
test("the least busy person gets the next job", () => {
  const team = [
    { uid: "a", name: "Amina" },
    { uid: "b", name: "Bello" },
  ];
  assert.equal(leastBusy(team, { a: 3, b: 1 }).uid, "b");
  assert.equal(leastBusy(team, { a: 1, b: 1 }, { a: 200, b: 100 }).uid, "b"); // waited longer
  assert.equal(leastBusy([], {}), null);
});
test("money owed never goes below zero", () => {
  assert.equal(owedOn({ total: 1000, paid: 700 }), 300);
  assert.equal(owedOn({ total: 1000, paid: 1200 }), 0);
});
