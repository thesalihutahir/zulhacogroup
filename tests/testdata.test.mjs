import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "fs";

// lib/testdata.js is server-only; check the rules it relies on from its source.
const src = readFileSync(new URL("../lib/testdata.js", import.meta.url), "utf8");
const list = JSON.parse("[" + src.match(/BUSINESS_COLLECTIONS = \[([\s\S]*?)\];/)[1].replace(/,\s*$/, "") + "]");

test("go-live clear never touches configuration, content or staff", () => {
  for (const keep of ["settings", "roles", "system", "staff", "services", "posts", "portfolio", "jobs", "companyDocs"])
    assert.ok(!list.includes(keep), keep);
  for (const gone of ["requests", "orders", "invoices", "payments", "customers", "activity", "counters"])
    assert.ok(list.includes(gone), gone);
});

test("test sign-ins use the reserved .test domain", () => {
  assert.match(src, /TEST_DOMAIN = "zulhaco\.test"/);
  const isTestEmail = (e) => /\.test$/i.test(String(e || "").trim());
  assert.equal(isTestEmail("ceo@zulhaco.test"), true);
  assert.equal(isTestEmail("someone@gmail.com"), false);
  assert.equal(isTestEmail("test@zulhaco.com"), false);
});
