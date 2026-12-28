import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  askUrl,
  divisionOfHost,
  divisionRedirects,
  divisionRewrites,
  divisionUrl,
  isOurHost,
  mainUrl,
  pathInDivision,
} from "../lib/core/division-address.js";

const { match, compile } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp");
const S = "https://zulhacogroup.com";

/** What the rules do with an address, the way Next.js and Cloudflare apply them: redirects first, then rewrites. */
function visit(url) {
  const u = new URL(url);
  const hit = (r) => new RegExp(`^${r.has[0].value}$`).test(u.hostname) && match(r.source)(u.pathname);
  for (const r of divisionRedirects(S)) {
    const m = hit(r);
    if (!m) continue;
    const to = new URL(r.destination);
    return `to ${to.origin}${compile(to.pathname, { validate: false })(m.params) || "/"}`;
  }
  for (const r of divisionRewrites(S)) {
    const m = hit(r);
    if (m) return `shows ${compile(r.destination)(m.params)}`;
  }
  return "as is";
}

test("a division's address shows that division's pages", () => {
  assert.equal(visit("https://prints.zulhacogroup.com/"), "shows /divisions/prints");
  assert.equal(visit("https://prints.zulhacogroup.com/services/banners"), "shows /divisions/prints/services/banners");
  assert.equal(visit("https://aid.zulhacogroup.com/contact"), "shows /divisions/aid/contact");
  assert.equal(visit("https://apparel.zulhacogroup.com/portfolio"), "shows /divisions/apparel/portfolio");
});
test("the old addresses of division pages lead to the new ones", () => {
  assert.equal(visit(`${S}/divisions/prints`), "to https://prints.zulhacogroup.com/");
  assert.equal(visit(`${S}/divisions/prints/contact`), "to https://prints.zulhacogroup.com/contact");
  assert.equal(visit(`${S}/divisions/multimedia`), "to https://multimedia.zulhacogroup.com/");
});
test("account, paying, printed codes and the admin stay on the main address", () => {
  for (const p of [
    "/account",
    "/account/login",
    "/request-quote",
    "/invoice/INV-1/pay",
    "/v/r/INV-1/K7M4PX2R",
    "/admin/jobs/1",
    "/services",
    "/donate",
    "/contact/more",
  ]) {
    assert.equal(visit(`https://prints.zulhacogroup.com${p}`), `to ${S}${p}`);
    assert.equal(visit(`${S}${p}`), "as is");
  }
});
test("files and form calls are answered on every address", () => {
  for (const p of ["/api/requests", "/_next/static/a.js", "/images/a.webp", "/robots.txt", "/sitemap.xml"])
    assert.equal(visit(`https://prints.zulhacogroup.com${p}`), "as is");
});
test("other hosts are left alone", () => {
  assert.equal(visit("https://zulhacogroup.vercel.app/divisions/prints"), "as is");
  assert.equal(visit("https://prints-zulhacogroup.com/account"), "as is");
  assert.deepEqual(divisionRedirects("https://zulhacogroup.vercel.app"), []);
  assert.deepEqual(divisionRewrites("https://zulhacogroup.vercel.app"), []);
});
test("links", () => {
  assert.equal(divisionUrl("prints", "/", S), "https://prints.zulhacogroup.com/");
  assert.equal(divisionUrl("prints", "/portfolio", "http://localhost:3005"), "http://prints.localhost:3005/portfolio");
  const old = "https://zulhacogroup.vercel.app";
  assert.equal(divisionUrl("prints", "/", old), "/divisions/prints");
  assert.equal(divisionUrl("prints", "/#services", old), "/divisions/prints#services");
  assert.equal(divisionUrl("prints", "/contact", old), "/divisions/prints/contact");
  assert.equal(mainUrl("/account", S), `${S}/account`);
  assert.equal(mainUrl("/account", old), "/account");
  assert.match(askUrl("aid", { open: false, href: "/contact?division=aid" }), /aid\..*\/contact$/);
  assert.equal(pathInDivision("prints", "/divisions/prints"), "/");
  assert.equal(pathInDivision("prints", "/divisions/prints/portfolio"), "/portfolio");
  assert.equal(pathInDivision("prints", "/portfolio"), "/portfolio");
});
test("which hosts are ours", () => {
  assert.equal(divisionOfHost("prints.zulhacogroup.com", S), "prints");
  assert.equal(divisionOfHost("zulhacogroup.com", S), null);
  assert.equal(isOurHost("ZULHACOGROUP.com:443", S), true);
  assert.equal(isOurHost("prints.zulhacogroup.com.evil.ng", S), false);
});
