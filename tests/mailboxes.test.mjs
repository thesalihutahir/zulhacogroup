import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../lib/core/mailboxes.js";
import { plainText } from "../lib/core/email-send.js";

test("which address an email is for", () => {
  assert.equal(M.boxOf("Prints+jan@Zulhacogroup.com"), "prints");
  assert.equal(M.boxOf("prints@zulhacogroup.com.evil.example"), null);
  assert.equal(M.boxOf("salihutahir@zulhacogroup.com"), null);
  assert.deepEqual(M.forwards("not json"), {});
});
test("who is it really from", () => {
  const pass = "mx.cloudflare.net; dkim=pass; spf=pass; dmarc=pass policy.dmarc=none";
  assert.equal(M.senderCheck(pass, "a@bank.com"), "yes");
  assert.equal(M.senderCheck("mx.cloudflare.net; spf=softfail; dmarc=fail", "a@bank.com"), "no");
  assert.equal(M.senderCheck("mx.cloudflare.net; dmarc=none", "a@small.shop"), "unknown");
  assert.equal(M.senderCheck("mx.cloudflare.net; dmarc=none", "ceo@zulhacogroup.com"), "no"); // claims to be us
});
test("nothing in an email's layout can run", () => {
  const out = M.safeHtml(
    `<meta http-equiv=refresh content="0;url=//evil"><base href=//evil><p onmouseover='x()'>Hi</p><a href="javascript:alert(1)">a</a><svg onload=x()><iframe src=//evil></iframe><img src=cid:a%40b><form action=//evil><input></form>`,
    (cid) => `/pic/${cid}`
  );
  assert.equal(out, `<p>Hi</p><a href="#">a</a>`);
  assert.equal(
    M.safeHtml(`<img src="cid:a%40b">`, (c) => `/pic/${c}`),
    `<img src="/pic/a@b">`
  );
});
test("the words of an email", () => {
  assert.equal(
    M.wordsOf("<head><title>x</title></head><style>p{}</style><p>Hello&nbsp;Musa</p>", plainText),
    "Hello Musa"
  );
  assert.deepEqual(M.splitQuote("> all quoted\n> here"), { text: "> all quoted\n> here", quote: "" });
  assert.equal(M.splitQuote("Fine.\n\n-----Original Message-----\nFrom: x").text, "Fine.");
});
test("addresses as people type them", () => {
  assert.deepEqual(M.readAddresses("a@b.com, Musa <C@d.com>; a@b.com"), { list: ["a@b.com", "c@d.com"], bad: [] });
  assert.deepEqual(M.readAddresses("a@b").bad, ["a@b"]);
});
test("references keep the first message and stay short", () => {
  const r = M.referencesFor(
    Array.from({ length: 40 }, (_, i) => `${"x".repeat(150)}${i}@a.com`),
    "last@a.com"
  );
  assert.ok(r.length <= 1900 && r.startsWith(`<${"x".repeat(150)}0@`) && r.endsWith("<last@a.com>"));
});
