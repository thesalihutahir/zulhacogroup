import { test } from "node:test";
import assert from "node:assert/strict";
import { describeActivity } from "../lib/core/activity-text.js";

const actor = { name: "Salihu Tahir" };

test("task assignment reads as a sentence with both names", () => {
  assert.equal(
    describeActivity({
      actor,
      action: "task.create",
      ref: { id: "t1", label: "Print 500 flyers" },
      detail: { to: "Ibrahim Abubakar" },
    }),
    "Salihu Tahir assigned “Print 500 flyers” to Ibrahim Abubakar"
  );
});
test("money and references are included", () => {
  assert.equal(
    describeActivity({ actor, action: "payment.record", ref: { ref: "ZG-PR-2026-0005" }, detail: { amount: 11250 } }),
    "Salihu Tahir recorded a ₦11,250 payment on ZG-PR-2026-0005"
  );
  assert.equal(
    describeActivity({
      actor,
      action: "order.status",
      ref: { ref: "ZG-PR-2026-0003" },
      detail: { to: "in_production" },
    }),
    "Salihu Tahir moved order ZG-PR-2026-0003 to In production"
  );
});
test("older entries without names still read well", () => {
  assert.equal(describeActivity({ actor, action: "task.delete", ref: { id: "x" } }), "Salihu Tahir deleted the task");
  assert.equal(
    describeActivity({ actor: { system: true }, action: "request.created", ref: { ref: "ZG-AP-2026-0001" } }),
    "A customer sent a new request ZG-AP-2026-0001"
  );
});
test("unknown actions fall back to readable words", () => {
  assert.equal(describeActivity({ actor, action: "widget.do_thing" }), "Salihu Tahir: widget do thing");
});
