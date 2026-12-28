// Sign-in, confirm and password emails: our own words, our own pages, never Firebase's.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.NEXT_PUBLIC_SITE_URL = "https://zulhacogroup.com";
process.env.RESEND_API_KEY = "re_test";
process.env.EMAIL_FROM = "Zulhaco Group <contact@zulhacogroup.com>";
const google = globalThis.fetch,
  mails = [];
let mailWorks = true;
globalThis.fetch = async (url, opts = {}) => {
  const answer = (status, x) => new Response(JSON.stringify(x), { status });
  if (String(url).endsWith("accounts:sendOobCode")) {
    const b = JSON.parse(opts.body);
    if (b.email === "nobody@example.com") return answer(400, { error: { message: "EMAIL_NOT_FOUND" } });
    const mode = { PASSWORD_RESET: "resetPassword", VERIFY_EMAIL: "verifyEmail", EMAIL_SIGNIN: "signIn" }[
      b.requestType
    ];
    assert.equal(b.returnOobLink, true); // otherwise Firebase sends its own email as well
    return answer(200, {
      oobLink: `https://zulhaco.firebaseapp.com/__/auth/action?mode=${mode}&oobCode=se-cr_et&apiKey=pub&lang=en`,
    });
  }
  if (String(url).startsWith("https://api.resend.com/")) {
    if (!mailWorks) return answer(500, {});
    mails.push(JSON.parse(opts.body));
    return answer(200, { id: "1" });
  }
  return google(url, opts);
};
const { POST } = await import("../../app/api/account/email-link/route.js");
let ip = 0;
const ask = async (b) => {
  const headers = { "x-forwarded-for": `10.0.0.${++ip}`, "cf-connecting-ip": `10.0.0.${ip}` };
  globalThis.__testHeaders = headers;
  const r = await POST(
    new Request("http://x/api/account/email-link", { method: "POST", headers, body: JSON.stringify(b) })
  );
  return { status: r.status, ...(await r.json()) };
};
/** The page the button of the last email opens. */
const button = () => {
  const m = mails.at(-1),
    href = /class="z-btn"[\s\S]*?href="([^"]+)"/.exec(m.html)?.[1] || /href="([^"]*code=[^"]*)"/i.exec(m.html)?.[1];
  assert.doesNotMatch(m.html + m.text, /firebaseapp/);
  return href.replaceAll("&amp;", "&");
};

test("a customer's new password is chosen on our page", async () => {
  assert.equal((await ask({ kind: "reset", email: "Amina@Example.com", next: "/account/jobs" })).ok, true);
  assert.deepEqual(mails.at(-1).to, ["amina@example.com"]);
  assert.match(mails.at(-1).from, /contact@zulhacogroup\.com/);
  assert.equal(button(), "https://zulhacogroup.com/account/password?code=se-cr_et&next=%2Faccount%2Fjobs");
});
test("staff choose theirs on the admin's page", async () => {
  await ask({ kind: "reset", email: "musa@example.com", staff: true });
  const u = new URL(button());
  assert.equal(u.host, "admin.zulhacogroup.com");
  assert.equal(u.pathname, "/login/password");
  assert.equal(u.searchParams.get("code"), "se-cr_et");
});
test("the sign-in link opens our page with what Firebase needs to finish", async () => {
  await ask({ kind: "signin", email: "amina@example.com" });
  assert.equal(button(), "https://zulhacogroup.com/account/verify?mode=signIn&oobCode=se-cr_et&apiKey=pub");
});
test("a link can only lead on to a page of ours", async () => {
  for (const next of ["https://bad.example", "//bad.example", "/\\bad.example", "/admin/x", 7]) {
    await ask({ kind: "reset", email: `x${++ip}@example.com`, next });
    assert.equal(new URL(button()).searchParams.get("next"), "/account");
  }
});
test("an address without an account gets the same answer and no email", async () => {
  const n = mails.length;
  assert.deepEqual(await ask({ kind: "reset", email: "nobody@example.com" }), { status: 200, ok: true });
  assert.equal(mails.length, n);
});
test("bad requests, floods and a broken mail service are told apart", async () => {
  assert.equal((await ask({ kind: "other", email: "a@example.com" })).status, 400);
  assert.equal((await ask({ kind: "reset", email: "not an email" })).status, 400);
  assert.equal((await ask({ kind: "confirm", idToken: "made.up.token" })).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await ask({ kind: "reset", email: "many@example.com" })).status, 200);
  assert.equal((await ask({ kind: "reset", email: "many@example.com" })).status, 429);
  mailWorks = false;
  assert.equal((await ask({ kind: "reset", email: "late@example.com" })).status, 503);
  mailWorks = true;
});
test("Firebase's own emails, if it ever stands in, still land on our pages", async () => {
  const { default: Action } = await import("../../app/(site)/account/action/page.js");
  const to = (q) => Action({ searchParams: Promise.resolve(q) }).catch((e) => e.message.replace("REDIRECT:", ""));
  assert.equal(await to({ mode: "resetPassword", oobCode: "a+b" }), "/account/password?code=a%2Bb");
  assert.equal(
    await to({ mode: "resetPassword", oobCode: "a", continueUrl: "https://zulhacogroup.com/admin/login" }),
    "https://admin.zulhacogroup.com/login/password?code=a"
  );
  assert.equal(await to({ mode: "verifyEmail", oobCode: "a" }), "/account/confirm?code=a");
  assert.equal(
    await to({ mode: "signIn", oobCode: "a", apiKey: "k" }),
    "/account/verify?mode=signIn&oobCode=a&apiKey=k"
  );
  assert.equal(await to({}), "/account/login");
});
