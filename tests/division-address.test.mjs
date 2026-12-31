import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import {
  adminUrl,
  askUrl,
  divisionOfHost,
  addressRedirects,
  ADMIN_SECTIONS,
  fullAdminPath,
  isAdminPage,
  shortAdminPath,
  addressRewrites,
  divisionUrl,
  isOurHost,
  mainUrl,
  pathInDivision,
  quoteUrl,
} from "../lib/core/division-address.js";

const { match, compile } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp");
const S = "https://zulhacogroup.com";

/** What the rules do with an address, the way Next.js and Cloudflare apply them: redirects first, then rewrites. */
function visit(url) {
  const u = new URL(url);
  const hit = (r) => new RegExp(`^${r.has[0].value}$`).test(u.hostname) && match(r.source)(u.pathname);
  for (const r of addressRedirects(S)) {
    const m = hit(r);
    if (!m) continue;
    const to = new URL(r.destination);
    return `to ${to.origin}${compile(to.pathname, { validate: false })(m.params) || "/"}`;
  }
  for (const r of addressRewrites(S)) {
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
  assert.equal(
    visit("https://prints.zulhacogroup.com/portfolio/gift-boxes"),
    "shows /divisions/prints/portfolio/gift-boxes"
  );
});
test("the old addresses of division pages lead to the new ones", () => {
  assert.equal(visit(`${S}/divisions/prints`), "to https://prints.zulhacogroup.com/");
  assert.equal(visit(`${S}/divisions/prints/contact`), "to https://prints.zulhacogroup.com/contact");
  assert.equal(visit(`${S}/divisions/multimedia`), "to https://multimedia.zulhacogroup.com/");
});
test("account, paying and printed codes stay on the main address", () => {
  for (const p of [
    "/account",
    "/account/login",
    "/invoice/INV-1/pay",
    "/v/r/INV-1/K7M4PX2R",
    "/services",
    "/donate",
    "/contact/more",
  ]) {
    assert.equal(visit(`https://prints.zulhacogroup.com${p}`), `to ${S}${p}`);
    assert.equal(visit(`${S}${p}`), "as is");
  }
});
test("the admin has its own address, without /admin in it, and old links lead to it", () => {
  const A = "https://admin.zulhacogroup.com";
  assert.equal(visit(`${S}/admin`), `to ${A}/`);
  assert.equal(visit(`${S}/admin/orders/ab12/label`), `to ${A}/orders/ab12/label`);
  assert.equal(visit(`${A}/admin`), `to ${A}/`);
  assert.equal(visit(`${A}/admin/login`), `to ${A}/login`);
  assert.equal(visit("https://prints.zulhacogroup.com/admin/jobs"), `to ${S}/admin/jobs`);
  assert.equal(visit(`${A}/`), "shows /admin");
  assert.equal(visit(`${A}/login`), "shows /admin/login");
  assert.equal(visit(`${A}/customers/a.b@x.ng`), "shows /admin/customers/a.b@x.ng");
  for (const p of ["/api/admin/jobs", "/admin-sw.js", "/admin.webmanifest"]) assert.equal(visit(A + p), "as is");
  for (const p of ["/account", "/v/o/ZG-1/K7M4PX2R", "/invoice/INV-1", "/services", "/administration", "/jobsite"])
    assert.equal(visit(A + p), `to ${S}${p}`);
  for (const p of ["/admin-sw.js", "/admin.webmanifest", "/api/admin/jobs", "/api/paystack/webhook", "/privacy"])
    assert.equal(visit(S + p), "as is");
  assert.equal(adminUrl("/admin/jobs/1", S), `${A}/jobs/1`);
  assert.equal(adminUrl("/admin", S), `${A}/`);
  assert.equal(adminUrl("/admin/jobs/1", "https://zulhacogroup.vercel.app"), "/admin/jobs/1");
  assert.equal(isOurHost("admin.zulhacogroup.com", S), true);
  assert.ok(isAdminPage(`${A}/jobs`, S) && isAdminPage(`${S}/admin/jobs`, S) && !isAdminPage(`${S}/account`, S));
});
test("a mistyped admin link stays in the admin", () => {
  assert.equal(visit(`${S}/admin/nothing`), "to https://admin.zulhacogroup.com/admin/nothing");
  assert.equal(visit("https://admin.zulhacogroup.com/admin/nothing"), "as is");
  assert.equal(visit(`${S}/admin`), "to https://admin.zulhacogroup.com/");
  assert.equal(visit(`${S}/admin/jobs`), "to https://admin.zulhacogroup.com/jobs");
});
test("the admin's sections are its folders", () => {
  const dirs = (d) => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? [x.name] : []));
  const found = [...dirs("app/admin"), ...dirs("app/admin/(panel)")].filter((n) => !/^[([]/.test(n));
  assert.deepEqual([...ADMIN_SECTIONS].sort(), found.sort());
  for (const f of readdirSync("public")) assert.ok(!ADMIN_SECTIONS.includes(f), f);
});
test("admin paths, short and as the code knows them", () => {
  for (const [full, short] of [
    ["/admin", "/"],
    ["/admin/jobs?step=quote", "/jobs?step=quote"],
    ["/admin/me#security", "/me#security"],
    ["/admin?denied=1", "/?denied=1"],
  ]) {
    assert.equal(shortAdminPath(full), short);
    assert.equal(fullAdminPath(short), full);
    assert.equal(fullAdminPath(full), full);
  }
  for (const p of ["/api/files/1", "/administration", "https://wa.me/1"]) assert.equal(shortAdminPath(p), p);
});
test("files and form calls are answered on every address", () => {
  for (const p of ["/api/requests", "/_next/static/a.js", "/images/a.webp", "/robots.txt", "/sitemap.xml"])
    assert.equal(visit(`https://prints.zulhacogroup.com${p}`), "as is");
});
test("other hosts are left alone", () => {
  assert.equal(visit("https://zulhacogroup.vercel.app/divisions/prints"), "as is");
  assert.equal(visit("https://prints-zulhacogroup.com/account"), "as is");
  assert.deepEqual(addressRedirects("https://zulhacogroup.vercel.app"), []);
  assert.deepEqual(addressRewrites("https://zulhacogroup.vercel.app"), []);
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
test("each division has its own request form", () => {
  assert.equal(visit("https://prints.zulhacogroup.com/request-quote"), "as is");
  assert.equal(visit("https://prints.zulhacogroup.com/request-quote/more"), `to ${S}/request-quote/more`);
  assert.equal(visit("https://admin.zulhacogroup.com/request-quote"), `to ${S}/request-quote`);
  assert.equal(quoteUrl("prints", "", S), "https://prints.zulhacogroup.com/request-quote");
  assert.equal(
    quoteUrl("prints", "division=aid&service=flyers", S),
    "https://prints.zulhacogroup.com/request-quote?service=flyers"
  );
  const old = "https://zulhacogroup.vercel.app";
  assert.equal(quoteUrl("prints", "service=flyers", old), "/request-quote?division=prints&service=flyers");
});
