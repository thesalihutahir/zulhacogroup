import test from "node:test";
import assert from "node:assert/strict";
import { customerDocId, customerFigures, jobsOf, mergeCustomers, phoneKey } from "../lib/core/customers.js";

test("a phone number is the same however it is written", () => {
  assert.equal(phoneKey("0803 000 0142"), phoneKey("+234 803 000 0142"));
  assert.equal(phoneKey("12"), "");
  assert.equal(customerDocId({ email: "A@B.com", phone: "0803" }), "a@b.com");
  assert.equal(customerDocId({ phone: "0803 000 0142" }), "phone:08030000142");
});

test("somebody known by phone and later by email is shown once, with the jobs of both", () => {
  const all = mergeCustomers([
    { id: "phone:08030000142", name: "Amina", phone: "08030000142" },
    { id: "amina@x.com", name: "Amina Bello", email: "amina@x.com", phone: "+2348030000142" },
    { id: "phone:08060000199", name: "Zainab", phone: "08060000199" },
  ]);
  assert.deepEqual(all.map((c) => c.name).sort(), ["Amina Bello", "Zainab"]);
  const amina = all.find((c) => c.email);
  const orders = [
    {
      id: "o1",
      requestId: "r1",
      status: "in_production",
      total: 90000,
      paid: 45000,
      customer: { phone: "0803 000 0142" },
    },
    {
      id: "o2",
      requestId: "r2",
      status: "in_production",
      total: 10000,
      paid: 10000,
      customerEmail: "amina@x.com",
    },
    {
      id: "o3",
      requestId: "r3",
      status: "in_production",
      total: 5000,
      paid: 0,
      customer: { phone: "08060000199" },
    },
  ];
  const requests = [
    { id: "r1", status: "converted", contact: { phone: "08030000142" } },
    { id: "r4", status: "new", customerEmail: "amina@x.com" },
  ];
  assert.equal(jobsOf(amina.keys, orders).length, 2);
  const f = customerFigures(amina.keys, requests, orders);
  assert.equal(f.jobs, 3);
  assert.equal(f.owes, 45000);
});
