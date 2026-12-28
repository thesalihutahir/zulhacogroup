import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../lib/core/mailboxes.js";
import { plainText } from "../lib/core/email-send.js";

test("which address an email is for", () => {
  assert.equal(M.nameAt("Prints+jan@Zulhacogroup.com"), "prints");
  assert.equal(M.nameAt("prints@zulhacogroup.com.evil.example"), null);
  assert.deepEqual(M.forwards("not json"), {});
});
test("names a staff member can have", () => {
  for (const ok of ["halima", "halima.yusuf", "h2", "musa-ali"]) assert.equal(M.nameProblem(ok), null, ok);
  for (const no of [
    "h",
    "halima.",
    "a..b",
    "2pac",
    "Halima",
    "a b",
    "a@b",
    "x".repeat(31),
    "prints",
    "ceo",
    "postmaster",
  ])
    assert.ok(M.nameProblem(no), no);
  assert.equal(M.suggestName("  Hálima Yusuf"), "halima");
  assert.equal(M.suggestName("Halima Yusuf", ["halima"]), "halima.yusuf");
  assert.equal(M.suggestName("Halima", ["halima"]), "");
  assert.equal(M.suggestName(""), "");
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
test("an email's design: pictures, earlier messages and long links", () => {
  assert.equal(
    M.safeHtml(`<a target="_top" href="https://a.b">x</a><img src="http://a.b/c.png">`),
    `<a href="https://a.b">x</a><img src="https://a.b/c.png">`
  );
  assert.ok(!M.mailHead({ pictures: false }).includes("https:"));
  assert.ok(
    M.hasRemotePictures(`<td style="background:url('https://a.b/c.png')">`) &&
      !M.hasRemotePictures(`<img src="/api/x">`)
  );
  const answer = `Fine<div class="gmail_quote">On Monday</div>`;
  assert.ok(M.folds(answer, "On Monday, Musa wrote:"));
  assert.ok(!M.folds(answer, "") && !M.folds(answer, "---------- Forwarded message ---------"));
  assert.equal(M.shortLink("https://client.com/logo"), "https://client.com/logo");
  assert.equal(M.shortLink(`https://www.a.com/verify?token=${"x".repeat(300)}`), "a.com/verify…");
});
