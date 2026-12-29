// Email's two inboxes: folders, search, writing (drafts, later, undo, forward, design) and answering together.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";
import { watchPhones } from "./phones.mjs";

installFakeGoogle();
process.env.CRON_SECRET = "c".repeat(40);
process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = "b";
process.env.MAIL_FORWARD = JSON.stringify({ thesalihutahir: "cfo@x.com" });
const store = new Map(),
  google = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (!url.startsWith("https://storage.googleapis.com/")) return google(url, opts);
  const u = new URL(url),
    name = decodeURIComponent(u.pathname.split("/o/")[1]?.split("/copyTo/")[0] || "");
  if (u.searchParams.get("uploadType") === "resumable")
    return new Response("", { headers: { location: `https://up/${u.searchParams.get("name")}` } });
  if (u.searchParams.get("uploadType") === "multipart") {
    store.set(u.searchParams.get("name"), "image/png");
    return new Response("{}");
  }
  if (opts.method === "DELETE") {
    store.delete(name);
    return new Response(null, { status: 204 });
  }
  if (!store.has(name)) return new Response("", { status: 404 });
  if (u.pathname.includes("/copyTo/")) store.set(decodeURIComponent(u.pathname.split("/o/")[2]), store.get(name));
  return u.searchParams.get("alt") === "media"
    ? new Response("bytes", { headers: { "content-type": store.get(name) } })
    : new Response(JSON.stringify({ size: "10", contentType: store.get(name) }));
};
const outbox = [];
let refuse = null;
globalThis.__testMailer = {
  async send(m) {
    if (refuse) throw Object.assign(new Error("no"), { code: refuse });
    outbox.push(m);
    return { messageId: `<sent-${outbox.length}@zulhacogroup.com>` };
  },
};
const phones = watchPhones();
const { db } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const incoming = await import("../../app/api/mail/in/route.js");
const act = await import("../../app/api/admin/mail/route.js");
const drafts = await import("../../app/api/admin/mail/draft/route.js");
const upload = await import("../../app/api/admin/mail/upload/route.js");
const file = await import("../../app/api/admin/mail/file/route.js");
const app = await import("../../app/api/app/mail/route.js");
const cron = await import("../../app/api/cron/mail/route.js");
const { emptyMailBins } = await import("../../lib/mail.js");
const { runMailTimers } = await import("../../lib/mail-send.js");

const as = async (uid) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
const person = (uid, name, roleId, divisions, more) =>
  db()
    .collection("staff")
    .doc(uid)
    .set({ email: `${uid}@x.com`, name, active: true, assignments: [{ roleId, divisions }], ...more });
const post = async (h, body) => {
  globalThis.__testHeaders = { "cf-connecting-ip": "10.0.0.2" };
  const r = await h(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
const get = async (h, q = {}) => {
  const r = await h(new Request(`http://x/api?${new URLSearchParams(q)}`));
  return { status: r.status, ...(await r.json()) };
};
let n = 0;
const arrive = async (
  box,
  { from = "Amina Bello <amina@client.com>", subject, body = "Good morning.", extra = [] }
) => {
  await phones.give(db);
  const raw = [`From: ${from}`, `To: ${box}@zulhacogroup.com`, `Subject: ${subject}`, `Message-ID: <m${++n}@c.com>`];
  const r = await incoming.POST(
    new Request("http://x", {
      method: "POST",
      headers: { "x-mail-box": box, Authorization: `Bearer ${process.env.CRON_SECRET}` },
      body: [...raw, ...extra, "", body].join("\r\n"),
    })
  );
  assert.equal(r.status, 200);
  return r.json();
};
const listOf = (scope, more = {}) => get(act.GET, { scope, ...more });
const subjects = async (scope, more) => (await listOf(scope, more)).items.map((m) => m.subject);
const write = (more) => post(drafts.POST, { box: "prints", to: "", subject: "", html: "", files: [], ...more });
const told = async (uid) =>
  (await db().collection("inbox").where("uid", "==", uid).get()).docs.map((d) => d.data().title);
const announced = (uid) => phones.seen.filter((n) => n.uid === uid).map((n) => n.title);

test("My Inbox and Company Inbox are apart, and Email opens with both", async () => {
  await Promise.all([
    person("cfo", "Salihu Tahir", "cfo", ["*"]),
    person("desk", "Musa Ali", "sales_support", ["prints"], { mailName: "musa" }),
    person("maker", "Bala Sani", "operations", ["prints"], { mailName: "bala" }),
    person("aide", "Hauwa Idris", "sales_support", ["prints"], { title: "Shop assistant" }),
    db().collection("mailNames").doc("musa").set({ uid: "desk" }),
  ]);
  await arrive("prints", { subject: "Price of banners", body: "How much is a vinyl banner for the hall?" });
  await arrive("musa", { from: "Paper Shop <paper@shop.com>", subject: "New price list" });
  await as("desk");
  assert.deepEqual(await subjects("mine"), ["New price list"]);
  assert.deepEqual(await subjects("company"), ["Price of banners"]);
  const home = await get(app.GET, { home: 1 });
  assert.deepEqual([home.mine.address, home.mine.unread, home.mine.items.length], ["musa@zulhacogroup.com", 1, 1]);
  assert.deepEqual([home.company.unread, home.company.open], [1, 1]);
  assert.deepEqual(home.company.boxes.at(-1), {
    id: "prints",
    address: "prints@zulhacogroup.com",
    label: "prints@",
    own: false,
    about: "Zulhaco Prints",
    unread: 1,
  });
  // Someone with only their own address has no Company Inbox.
  await as("maker");
  const bala = await get(app.GET, { home: 1 });
  assert.deepEqual([bala.mine.address, bala.company], ["bala@zulhacogroup.com", null]);
  // App versions from before the two inboxes still get one list of everything.
  await as("desk");
  assert.equal((await get(app.GET)).items.length, 2);
});

test("searching looks through the words of every email, and filters and older pages work", async () => {
  await as("desk");
  assert.deepEqual(await subjects("company", { q: "vinyl hall" }), ["Price of banners"]);
  assert.deepEqual(await subjects("company", { q: "ami ban" }), ["Price of banners"]);
  assert.deepEqual(await subjects("company", { q: "vinyl chairs" }), []);
  assert.deepEqual(await subjects("mine", { q: "vinyl" }), []);
  const t = db().collection("mailboxes").doc("info").collection("threads");
  for (let i = 1; i <= 70; i++)
    await t
      .doc(`older-${i}`)
      .set({ subject: `n${i}`, who: { email: "a@b.com" }, lastMs: i, inboxMs: i, unread: i === 3 });
  const first = await listOf("company", { box: "info" }),
    second = await listOf("company", { box: "info", before: first.next });
  assert.deepEqual([first.items.length, first.items[0].subject, second.items.length], [60, "n70", 10]);
  assert.equal(second.next, null);
  assert.deepEqual(await subjects("company", { box: "info", filter: "unread" }), ["n3"]);
});

test("stars, hiding until later, spam and blocking a sender", async () => {
  await as("desk");
  const [m] = (await listOf("mine")).items,
    move = (action, more = {}) => post(act.POST, { action, box: m.box, id: m.id, ...more });
  await move("star");
  assert.deepEqual(await subjects("mine", { view: "starred" }), ["New price list"]);
  assert.equal((await move("snooze", { until: 5 })).error, "Choose a time from now on.");
  await move("snooze", { until: Date.now() + 3600_000 });
  assert.deepEqual([await subjects("mine"), await subjects("mine", { view: "snoozed" })], [[], ["New price list"]]);
  assert.equal((await runMailTimers()).back, 0);
  await db()
    .collection("mailboxes")
    .doc("desk")
    .collection("threads")
    .doc(m.id)
    .update({ snoozeMs: Date.now() - 1 });
  assert.equal((await runMailTimers(Date.now() + 3601_000)).back, 1);
  assert.equal((await listOf("mine")).items[0].unread, true);
  assert.equal((await db().collection("mailTimers").get()).size, 0);

  await move("block");
  await arrive("musa", { from: "Paper Shop <paper@shop.com>", subject: "Buy now" });
  assert.deepEqual(await subjects("mine"), []);
  assert.deepEqual((await subjects("mine", { view: "spam" })).sort(), ["Buy now", "New price list"]);
  assert.equal((await listOf("mine")).counts.inbox, 0);
  assert.equal(announced("desk").filter((x) => /Paper Shop/.test(x)).length, 1);
  await move("inbox"); // not spam: they can write again
  await arrive("musa", { from: "Paper Shop <paper@shop.com>", subject: "Hello again" });
  assert.deepEqual((await subjects("mine")).sort(), ["Hello again", "New price list"]);

  const items = (await listOf("mine")).items.map(({ box, id }) => ({ box, id }));
  assert.equal((await post(act.POST, { action: "done", items: [...items, { box: "accounts", id: m.id }] })).moved, 2);
  assert.equal((await listOf("mine", { view: "done" })).items.length, 2);
  // Spam empties itself after a month, with the words kept for searching.
  assert.equal(await emptyMailBins(Date.now() + 31 * 864e5), 1);
  assert.deepEqual(await subjects("mine", { q: "buy" }), []);
});

test("a draft keeps its files, is only its writer's, and can be stopped after Send", async () => {
  await as("desk");
  const add = async (name, contentType) => {
    const u = await post(upload.POST, { name, size: 10, contentType });
    store.set(u.url.slice(11), contentType);
    return u;
  };
  const pdf = await add("price.pdf", "application/pdf"),
    pic = await add("banner.png", "image/png");
  const html = `<div>Hi <b>Amina</b><script>x()</script></div><img src="cid:${pic.key}">`;
  const d = (
    await write({
      to: "Amina <amina@client.com>",
      subject: "Your banner",
      html,
      files: [
        { key: pdf.key, receipt: pdf.receipt },
        { key: pic.key, receipt: pic.receipt },
      ],
    })
  ).draft;
  assert.equal(d.html, `<p>Hi <b>Amina</b></p><p><img src="cid:${pic.key}"></p>`);
  // Saved again with only the names of its files.
  const again = await write({ draft: d.id, to: d.to, subject: d.subject, html: d.html, files: d.files });
  assert.deepEqual(
    again.draft.files.map((f) => [f.name, f.inside]),
    [
      ["price.pdf", false],
      ["banner.png", true],
    ]
  );
  assert.deepEqual(await subjects("company", { view: "drafts" }), ["Your banner"]);
  const picture = () => file.GET(new Request(`http://x${d.files[1].view}`));
  assert.equal((await picture()).status, 200);
  await as("aide");
  assert.equal((await picture()).status, 404);
  assert.deepEqual(await subjects("company", { view: "drafts" }), []);
  assert.equal((await post(act.POST, { action: "sendNow", draft: d.id })).already, true); // and nothing went out
  await as("desk");

  const look = await post(act.POST, { action: "preview", draft: d.id });
  assert.match(look.html, /prints-letter\.png/);
  assert.match(look.html, /draft=/);
  await post(act.POST, { action: "queue", draft: d.id });
  assert.equal((await write({ draft: d.id, html: "x" })).status, 400); // no changes while it is going out
  await post(act.POST, { action: "stop", draft: d.id });
  assert.equal(outbox.length, 0);
  assert.equal((await db().collection("mailTimers").get()).size, 0);

  await post(act.POST, { action: "queue", draft: d.id });
  const sent = await post(act.POST, { action: "sendNow", draft: d.id });
  assert.equal(sent.kept, true);
  const m = outbox.at(-1);
  assert.deepEqual(
    m.attachments.map((a) => [a.filename, a.disposition, a.contentId]),
    [
      ["price.pdf", "attachment", undefined],
      ["banner.png", "inline", pic.key],
    ]
  );
  assert.match(m.html, /Zulhaco Prints<\/p>/);
  assert.match(m.html, /Musa Ali, Front Desk/); // who wrote, and their position
  assert.match(m.html, /prints-letter\.png/);
  assert.match(m.text, /^Hi Amina\n/);
  assert.equal((await post(act.POST, { action: "sendNow", draft: d.id })).already, true); // never twice
  assert.equal(outbox.length, 1);
  assert.deepEqual(await subjects("company", { view: "drafts" }), []);
  const t = await get(act.GET, { box: "prints", thread: sent.id });
  assert.match(t.messages[0].design.html, /prints-mark\.png/);
  assert.doesNotMatch(t.messages[0].design.html, /prefers-color-scheme:\s*dark/);
  assert.deepEqual(
    t.messages[0].files.map((f) => f.name),
    ["price.pdf"]
  );
});

test("sending later is done by the five-minute job, and a refusal comes back as a draft", async () => {
  await as("cfo");
  const save = async (more) =>
    (await write({ box: "thesalihutahir", to: "a@client.com", subject: "Later", html: "Good morning", ...more })).draft;
  const d = await save(),
    at = Date.now() + 7200_000;
  assert.equal((await post(act.POST, { action: "queue", draft: d.id, at })).status, 200);
  assert.deepEqual(await subjects("mine", { view: "later" }), ["Later"]);
  assert.deepEqual((await listOf("mine")).counts, { inbox: 0, drafts: 0, later: 1 });
  const run = () =>
    cron.GET(new Request("http://x", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } }));
  assert.equal((await cron.GET(new Request("http://x"))).status, 401);
  const before = outbox.length;
  await run();
  assert.equal(outbox.length, before);
  const due = async (id) => {
    await db()
      .collection("mailDrafts")
      .doc(id)
      .update({ sendMs: Date.now() - 1 });
    await db()
      .collection("mailTimers")
      .doc(`send-${id}`)
      .update({ atMs: Date.now() - 1 });
  };
  await due(d.id);
  assert.deepEqual(await subjects("mine", { view: "later" }), ["Later"]); // until it has really gone
  globalThis.__cookie = undefined;
  assert.deepEqual(await (await run()).json(), { sent: 1, back: 0 });
  const m = outbox.at(-1);
  assert.deepEqual(m.from, { email: "thesalihutahir@zulhacogroup.com", name: "Salihu Tahir" });
  assert.match(m.html, /CFO, Zulhaco Group/);
  assert.match(m.html, /group-letter\.png/);

  await as("cfo");
  const e = await save({ subject: "Refused" });
  await post(act.POST, { action: "queue", draft: e.id, at });
  await due(e.id);
  refuse = "E_RECIPIENT_SUPPRESSED";
  await run();
  refuse = null;
  const back = (await get(app.GET, { write: 1, draft: e.id })).draft;
  assert.match(back.problem, /refused an earlier email/);
  assert.ok((await told("cfo")).includes("An email was not sent"));
  // One that stopped half way is never sent again by itself.
  await post(act.POST, { action: "queue", draft: e.id, at });
  await due(e.id);
  await db()
    .collection("mailDrafts")
    .doc(e.id)
    .update({ sending: Date.now() - 11 * 60000 });
  const count = outbox.length;
  await run();
  assert.equal(outbox.length, count);
  assert.match((await get(app.GET, { write: 1, draft: e.id })).draft.problem, /not sure this was sent/);
  assert.equal((await post(act.POST, { action: "drop", draft: e.id })).dropped, true);
  assert.equal(
    (await post(act.POST, { action: "queue", draft: (await save({ to: "" })).id })).error,
    "Add who it is for."
  );
});

test("forwarding sends the message on as it was, with its files", async () => {
  await as("desk");
  const r = await arrive("prints", {
    subject: "Our logo",
    extra: ['Content-Type: multipart/mixed; boundary="b"'],
    body: [
      "--b",
      'Content-Type: text/html; charset="utf-8"',
      "",
      '<html><head><title>t</title></head><body><b>Our logo</b> is here<img src="cid:pic1"></body></html>',
      "--b",
      'Content-Type: image/png; name="logo.png"',
      "Content-Transfer-Encoding: base64",
      "Content-ID: <pic1>",
      'Content-Disposition: inline; filename="logo.png"',
      "",
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "--b--",
    ].join("\r\n"),
  });
  const { draft } = await post(act.POST, { action: "forward", box: "prints", id: r.thread, msg: r.id });
  const { draft: d, senders } = await get(app.GET, { write: 1, draft });
  assert.ok(senders.some((x) => x.id === "prints" && x.card.name));
  assert.deepEqual([d.subject, d.forwards.from, d.files], ["Fwd: Our logo", "Amina Bello", []]);
  await write({ draft, to: "designer@x.com", subject: d.subject, html: "<p>Please use this.</p>" });
  await post(act.POST, { action: "queue", draft });
  await post(act.POST, { action: "sendNow", draft });
  const m = outbox.at(-1);
  assert.match(m.html, /Please use this[\s\S]*Forwarded message[\s\S]*amina@client\.com[\s\S]*<b>Our logo<\/b>/);
  assert.doesNotMatch(m.html, /<title>t<\/title>/);
  assert.equal(m.attachments[0].disposition, "inline");
  assert.ok(m.html.includes(`cid:${m.attachments[0].contentId}`));
  assert.match(m.text, /Forwarded message[\s\S]*Our logo is here/);
  assert.equal(m.headers, undefined);
});

test("Company Inbox: taking an email, giving it to someone, notes, and who answered", async () => {
  await as("desk");
  const [m] = (await listOf("company", { box: "prints", view: "open", q: "" })).items.filter(
      (x) => x.subject === "Price of banners"
    ),
    say = (action, more) => post(act.POST, { action, box: "prints", id: m.id, ...more }),
    open = () => get(act.GET, { box: "prints", thread: m.id });
  assert.equal(m.open, true);
  let t = await open();
  assert.deepEqual(
    t.helpers.map((h) => h.name),
    ["Hauwa Idris", "Musa Ali", "Salihu Tahir"]
  );
  assert.equal((await say("assign", { uid: "maker" })).error, "They cannot use this address.");
  await say("assign", { uid: "aide" });
  assert.ok((await told("aide")).includes("Musa Ali gave you an email to answer"));
  await say("note", { text: "We have the vinyl." });
  t = await open();
  assert.deepEqual(
    [t.company.open, t.company.helper.name, t.company.notes[0].text],
    [false, "Hauwa Idris", "We have the vinyl."]
  );
  // Their next email goes to whoever answers it, and nobody else is disturbed.
  const before = announced("desk").length;
  await arrive("prints", { subject: "Re: Price of banners", extra: ["In-Reply-To: <m1@c.com>"], body: "Any news?" });
  assert.equal(announced("desk").length, before);
  assert.ok(announced("aide").some((x) => /Email to prints@/.test(x)));
  await as("aide");
  assert.deepEqual(await subjects("company", { view: "helping" }), ["Price of banners"]);
  await post(act.POST, { action: "send", box: "prints", thread: m.id, to: "amina@client.com", body: "₦9,000 each." });
  const sent = outbox.at(-1);
  assert.match(sent.html, /Hauwa Idris, Shop assistant/);
  assert.doesNotMatch(sent.html, /prints-letter\.png/); // an answer has only the card
  const row = (await listOf("company", { box: "prints" })).items.find((x) => x.id === m.id);
  assert.deepEqual([row.answered, row.helper], ["Hauwa Idris", { name: "Hauwa Idris", me: true }]);
  // Not for one's own inbox.
  await as("desk");
  const [own] = (await listOf("mine", { view: "done" })).items;
  assert.equal((await post(act.POST, { action: "note", box: own.box, id: own.id, text: "x" })).status, 400);
});

test("the customer behind an email, names while typing, and ready answers", async () => {
  await as("desk");
  const id = (await listOf("company", { box: "prints" })).items.find((x) => x.subject === "Price of banners").id;
  assert.match(
    (await get(act.GET, { box: "prints", thread: id })).customer.href,
    /jobs\/new\?name=Amina\+Bello&email=/
  );
  await db().collection("customers").doc("amina@client.com").set({ name: "Amina Bello", email: "amina@client.com" });
  const c = (await get(act.GET, { box: "prints", thread: id })).customer;
  assert.deepEqual([c.title, c.href], ["Amina Bello is a customer", "/admin/customers/amina%40client.com"]);
  const names = async (q) => (await get(act.GET, { people: q })).people.map((p) => [p.name, p.kind]);
  assert.deepEqual(await names("mus"), [["Musa Ali", "Staff"]]);
  assert.deepEqual(await names("bel"), [["Amina Bello", "Customer"]]);
  assert.deepEqual(await names("acc"), [["Zulhaco Group Accounts", "Company"]]);

  const a = await post(act.POST, { action: "saveAnswer", title: "Opening hours", html: "<p>Nine to five.</p>" });
  const all = async () => (await get(act.GET, { answers: 1 })).answers.map((x) => x.text);
  assert.deepEqual(await all(), ["Nine to five."]);
  await post(act.POST, { action: "saveAnswer", id: a.id, title: "Opening hours", html: "<p>Nine to six.</p>" });
  assert.deepEqual(await all(), ["Nine to six."]);
  await post(act.POST, { action: "dropAnswer", id: a.id });
  assert.deepEqual(await all(), []);
});
