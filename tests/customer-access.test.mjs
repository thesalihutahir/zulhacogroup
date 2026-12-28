import test from "node:test";
import assert from "node:assert/strict";
import { mayAct, isAssisted } from "../lib/core/customer-access.js";

const online = { customerEmail: "ada@x.com" },
  walkIn = { customerEmail: "bola@x.com", assisted: true, source: "walk-in" },
  walkInNoEmail = { customerEmail: null, assisted: true };

test("online requests: committing actions need the owner's account; messages work with the link", () => {
  assert.equal(mayAct({ request: online, action: "accept_quote", keyOk: true, sessionEmail: null }).needsLogin, true);
  assert.ok(mayAct({ request: online, action: "accept_quote", keyOk: false, sessionEmail: "ADA@x.com" }).ok);
  assert.ok(!mayAct({ request: online, action: "approve_proof", keyOk: true, sessionEmail: "eve@x.com" }).ok); // someone else's account
  assert.equal(mayAct({ request: online, action: "pay_balance", keyOk: true, sessionEmail: null }).needsLogin, true);
  assert.ok(mayAct({ request: online, action: "message", keyOk: true, sessionEmail: null }).ok);
  assert.ok(!mayAct({ request: online, action: "message", keyOk: false, sessionEmail: null }).ok);
});
test("walk-in and other staff-recorded requests: the secure link is enough; staff act for customers without accounts", () => {
  assert.ok(isAssisted(walkIn) && isAssisted({ createdByStaff: "u1" }));
  assert.ok(mayAct({ request: walkIn, action: "accept_quote", keyOk: true, sessionEmail: null }).ok);
  assert.ok(!mayAct({ request: walkInNoEmail, action: "accept_quote", keyOk: false, sessionEmail: null }).ok);
});
