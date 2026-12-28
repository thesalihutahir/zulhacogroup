// A customer's statement: their whole history, and only theirs.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.LINK_SECRET = "test-link-secret";
const { db } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const { loadPaper } = await import("../../lib/papers/load.js");

const put = (col, id, d) => db().collection(col).doc(id).set(d);
const as = async (uid) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
const person = (uid, roleId, divisions) =>
  put("staff", uid, { email: `${uid}@x.com`, name: uid, active: true, assignments: [{ roleId, divisions }] });
const sale = async (id, who, at, division = "prints") => {
  const x = { ...who, division, ref: id, total: 1000, paid: 0, createdAt: new Date(at) };
  await put("orders", `o-${id}`, { ...x, status: "confirmed" });
  await put("invoices", `i-${id}`, { ...x, orderId: `o-${id}`, number: `INV-${id}`, status: "issued" });
};
const year = { from: "2026-01", to: "2026-12" };

test("an old customer's invoices are still on their statement after 300 newer orders", async () => {
  await person("cfo", "cfo", ["*"]);
  const amina = { customerEmail: "amina@x.com", customer: { name: "Amina", phone: "08030000001" } };
  const walkIn = { customerEmail: null, customer: { name: "Bala", phone: "+234 803 000 0002" } };
  const newer = { customerEmail: null, customer: { name: "Other", phone: "08030000009" } };
  await put("customers", "amina@x.com", { name: "Amina", email: "amina@x.com", phone: "08030000001" });
  await put("customers", "phone:08030000002", { name: "Bala", email: null, phone: "08030000002" });
  await sale("AMINA", amina, "2026-01-05");
  await sale("BALA", walkIn, "2026-01-06");
  for (let i = 0; i < 301; i++) await sale(`N${i}`, newer, "2026-06-01");
  await as("cfo");
  for (const [id, mine] of [
    ["amina@x.com", "INV-AMINA"],
    ["phone:08030000002", "INV-BALA"],
  ]) {
    const p = await loadPaper("customer", id, year);
    assert.ok(!p.error, `${id}: ${p.error}`);
    const rows = JSON.stringify(p);
    assert.ok(rows.includes(mine), `${id} is missing ${mine}`);
    assert.ok(!rows.includes("INV-N"), `${id} shows another customer's invoice`);
  }
});
