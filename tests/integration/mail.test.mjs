// Company email: arriving, who may read which address, answering, sorting and the attachments.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle, signIns } from "./fake-firestore.mjs";

const { docs } = installFakeGoogle();
process.env.CRON_SECRET = "c".repeat(40);
process.env.MAIL_FORWARD = JSON.stringify({
  prints: "prints-gmail@x.com",
  thesalihutahir: "cfo@x.com",
  aikhaleel: "ceo@x.com",
  nonsense: "a@x.com",
});
process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = "b";
// Private storage, in memory.
const letters = [],
  store = new Map(),
  google = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url === "https://api.resend.com/emails") {
    letters.push(JSON.parse(opts.body));
    return new Response("{}");
  }
  if (!url.startsWith("https://storage.googleapis.com/")) return google(url, opts);
  const u = new URL(url);
  if (u.searchParams.get("uploadType") === "resumable")
    return new Response("", { headers: { location: `https://up/${u.searchParams.get("name")}` } });
  if (u.searchParams.get("uploadType") === "multipart") {
    store.set(u.searchParams.get("name"), Buffer.from(opts.body).length);
    return new Response("{}");
  }
  const name = decodeURIComponent(u.pathname.split("/o/")[1]);
  if (opts.method === "DELETE")
    return store.delete(name) ? new Response(null, { status: 204 }) : new Response("", { status: 404 });
  if (!store.has(name)) return new Response("", { status: 404 });
  return u.searchParams.get("alt") === "media"
    ? new Response("file bytes", { headers: { "content-type": "image/png" } })
    : new Response(JSON.stringify({ size: "10" }));
};
const outbox = [];
globalThis.__testMailer = {
  async send(m) {
    if (m.to[0] === "gone@client.com") throw Object.assign(new Error("no"), { code: "E_RECIPIENT_SUPPRESSED" });
    outbox.push(m);
    return { messageId: `<sent-${outbox.length}@zulhacogroup.com>` };
  },
};

const { db } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const { takeMail, WHOLE } = await import("../../live/mail.js");
const incoming = await import("../../app/api/mail/in/route.js");
const act = await import("../../app/api/admin/mail/route.js");
const picture = await import("../../app/api/app/mail/picture/route.js");
const inbox = await import("../../app/api/admin/inbox/route.js");
const upload = await import("../../app/api/admin/mail/upload/route.js");
const file = await import("../../app/api/admin/mail/file/route.js");
const list = await import("../../app/api/app/mail/route.js");
const thread = await import("../../app/api/app/mail/thread/route.js");
const settings = await import("../../app/api/admin/settings/route.js");
const users = await import("../../app/api/admin/users/route.js");
const { emptyMailBins, giveMailName } = await import("../../lib/mail.js");

const as = async (uid) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
const person = (uid, roleId, divisions = ["*"]) => {
  signIns.set(`${uid}@x.com`, true);
  return db()
    .collection("staff")
    .doc(uid)
    .set({ email: `${uid}@x.com`, name: uid, active: true, assignments: [{ roleId, divisions }] });
};
const post = async (h, body) => {
  globalThis.__testHeaders = { "cf-connecting-ip": "10.0.0.1" };
  const r = await h(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
const get = async (h, q = {}) => {
  const r = await h(new Request(`http://x/api?${new URLSearchParams(q)}`));
  return { status: r.status, ...(await r.json()) };
};
const boxes = async () => (await get(list.GET)).boxes.map((b) => b.id);
const mime = (
  to,
  { id, from = "Musa Ali <musa@client.com>", subject = "500 flyers", extra = [], body = "Good morning.\r\nHow much?" }
) => [`From: ${from}`, `To: ${to}`, `Subject: ${subject}`, `Message-ID: <${id}>`, ...extra, "", body].join("\r\n");
/** As Cloudflare hands an email to the Worker. */
const arrive = async (to, raw, { refuse } = {}) => {
  const seen = { forwarded: [], rejected: null };
  await takeMail(
    {
      to,
      raw: new Response(raw).body,
      forward: async (a) => {
        if (refuse) throw new Error("busy");
        seen.forwarded.push(a);
      },
      setReject: (why) => (seen.rejected = why),
    },
    process.env,
    (req) => incoming.POST(req)
  );
  return seen;
};

test("each person sees only the addresses that are theirs", async () => {
  await Promise.all([
    person("ceo", "ceo"),
    person("cfo", "cfo"),
    person("coo", "coo"),
    person("desk", "sales_support", ["prints"]),
    person("maker", "operations", ["prints"]),
  ]);
  const shared = ["info", "contact"],
    divisions = ["prints", "multimedia", "apparel", "aid"];
  await as("cfo");
  assert.deepEqual(await boxes(), ["thesalihutahir", ...shared, "accounts", ...divisions]);
  await as("ceo");
  assert.deepEqual(await boxes(), ["aikhaleel", ...shared, "accounts", ...divisions]);
  await as("coo");
  assert.deepEqual(await boxes(), [...shared, ...divisions]);
  await as("desk");
  assert.deepEqual(await boxes(), [...shared, "prints"]);
  await as("maker");
  assert.equal((await get(list.GET)).status, 403);
  globalThis.__cookie = undefined;
  assert.equal((await get(list.GET)).status, 401);
});

test("an email is kept once, copied to Gmail when that is on, and announced to those who read that address", async () => {
  const raw = mime("prints@zulhacogroup.com", { id: "m1@client.com" });
  assert.deepEqual((await arrive("Prints@zulhacogroup.com", raw)).forwarded, []); // copies are off to begin with
  await as("coo");
  assert.equal((await post(settings.POST, { mailCopies: true })).status, 403);
  await as("ceo");
  assert.equal((await post(settings.POST, { mailCopies: true })).status, 200);
  // The same email a second time.
  assert.deepEqual((await arrive("prints@zulhacogroup.com", raw)).forwarded, ["prints-gmail@x.com"]);
  await as("desk");
  const v = await get(list.GET, { box: "prints" });
  assert.equal(v.items.length, 1);
  assert.deepEqual(
    [v.items[0].who, v.items[0].subject, v.items[0].unread, v.unread],
    ["Musa Ali", "500 flyers", true, 1]
  );
  const told = (await db().collection("inbox").get()).docs.map((d) => d.data());
  assert.deepEqual(told.map((n) => n.uid).sort(), ["ceo", "cfo", "coo", "desk"]);
  assert.equal(told[0].href, v.items[0].href);
  const r = await incoming.POST(
    new Request("http://x", { method: "POST", headers: { "x-mail-box": "prints" }, body: raw })
  );
  assert.equal(r.status, 401); // only our own Worker
});

test("Gmail being busy does not lose an email, and losing both asks the sender to try again", async () => {
  const seen = await arrive("prints@zulhacogroup.com", mime("p", { id: "m2@client.com", subject: "Banner" }), {
    refuse: true,
  });
  assert.deepEqual(seen.forwarded, []);
  await as("desk");
  assert.equal((await get(list.GET, { box: "prints" })).items[0].subject, "Banner");
  await assert.rejects(
    takeMail(
      {
        to: "prints@zulhacogroup.com",
        raw: new Response("x").body,
        forward: async () => Promise.reject(new Error("busy")),
      },
      process.env,
      async () => new Response("no", { status: 500 })
    ),
    /Try again later/
  );
  assert.match((await arrive("nobody@zulhacogroup.com", "x")).rejected, /no such address/);
  // With copies off, Gmail still catches what could not be kept.
  await as("ceo");
  await post(settings.POST, { mailCopies: false });
  const saved = [];
  await takeMail(
    { to: "prints@zulhacogroup.com", raw: new Response("x").body, forward: async (a) => saved.push(a) },
    process.env,
    async () => new Response("no", { status: 500 })
  );
  assert.deepEqual(saved, ["prints-gmail@x.com"]);
});

test("an answer goes out in the same conversation, and their answer comes back to it", async () => {
  await as("desk");
  const m = (await get(list.GET, { box: "prints" })).items.find((x) => x.subject === "500 flyers");
  const t = await get(thread.GET, { box: "prints", id: m.id });
  assert.deepEqual(t.reply, { to: ["musa@client.com"], cc: [] });
  const r = await post(act.POST, {
    action: "send",
    box: "prints",
    thread: m.id,
    to: t.reply.to.join(),
    body: "₦45,000 <delivered>.",
  });
  assert.deepEqual([r.status, r.id, r.kept], [200, m.id, true]);
  const sent = outbox.at(-1);
  assert.deepEqual(sent.from, { email: "prints@zulhacogroup.com", name: "Zulhaco Prints" });
  assert.equal(sent.subject, "Re: 500 flyers");
  assert.equal(sent.headers["In-Reply-To"], "<m1@client.com>");
  assert.match(sent.html, /&lt;delivered&gt;/);
  assert.match(sent.text, /Musa Ali wrote:\n> Good morning/);

  await arrive(
    "prints@zulhacogroup.com",
    mime("prints", {
      id: "m3@client.com",
      subject: "Re: 500 flyers",
      extra: ["In-Reply-To: <sent-1@zulhacogroup.com>"],
      body: "Yes please.\r\n\r\nOn Mon, 28 Dec 2026 at 20:00, Zulhaco Prints wrote:\r\n> 45,000\r\n> ok",
    })
  );
  const full = await get(thread.GET, { box: "prints", id: m.id });
  assert.deepEqual(
    full.messages.map((x) => [x.mine, x.text]),
    [
      [false, "Good morning.\nHow much?"],
      [true, "₦45,000 <delivered>."],
      [false, "Yes please."],
    ]
  );
  assert.equal(full.messages[1].by, "desk");
});

test("nobody reads or writes from an address that is not theirs", async () => {
  const seen = await arrive(
    "thesalihutahir@zulhacogroup.com",
    mime("t", { id: "p1@bank.com", subject: "Private", from: "bank@bank.com" })
  );
  assert.deepEqual([seen.forwarded, seen.rejected], [[], null]); // a director's own: no copy in Gmail
  const told = (await db().collection("inbox").get()).docs
    .map((d) => d.data())
    .filter((n) => /bank@bank/.test(n.title));
  assert.deepEqual(
    told.map((n) => n.uid),
    ["cfo@x.com"]
  ); // its owner alone (the test's sign-in ids are emails)
  await as("cfo");
  const id = (await get(list.GET, { box: "thesalihutahir" })).items[0].id;
  for (const who of ["ceo", "coo", "desk"]) {
    await as(who);
    assert.equal((await get(thread.GET, { box: "thesalihutahir", id })).status, 404);
    assert.equal((await post(act.POST, { action: "bin", box: "thesalihutahir", id })).status, 403);
    const send = { action: "send", box: "thesalihutahir", to: "a@b.com", subject: "x", body: "x" };
    assert.equal((await post(act.POST, send)).status, 403);
    assert.ok(!(await get(list.GET)).items.some((x) => x.subject === "Private"));
  }
});

test("mistakes are explained and nothing is sent", async () => {
  await as("desk");
  const n = outbox.length,
    send = (x) => post(act.POST, { action: "send", box: "prints", to: "a@b.com", subject: "Hi", body: "Hi", ...x });
  assert.match((await send({ to: "musa at gmail" })).error, /does not look right/);
  assert.match((await send({ to: "" })).error, /who it is for/);
  assert.match((await send({ subject: "" })).error, /subject/);
  assert.match((await send({ body: " " })).error, /message/);
  assert.match((await send({ to: "x@y.test" })).error, /test address/);
  assert.match((await send({ to: "gone@client.com" })).error, /refused an earlier email/);
  assert.equal(outbox.length, n);
});

test("attachments: theirs are private, ours are checked and sent", async () => {
  const png = Buffer.from("89504e470d0a1a0a0000", "hex").toString("base64");
  const raw = [
    "From: Musa <musa@client.com>",
    "To: prints@zulhacogroup.com",
    "Subject: Logo",
    "Message-ID: <f1@client.com>",
    'Content-Type: multipart/mixed; boundary="b"',
    "",
    "--b",
    "Content-Type: text/html",
    "",
    '<style>p{}</style><p onclick="x()">See <img src="cid:pic"></p><script>alert(1)</script>',
    "--b",
    'Content-Type: image/png; name="logo.png"',
    "Content-Disposition: attachment; filename=logo.png",
    "Content-ID: <pic>",
    "Content-Transfer-Encoding: base64",
    "",
    png,
    "--b",
    'Content-Type: image/png; name="fake.png"',
    "Content-Disposition: attachment; filename=fake.png",
    "",
    "<html>not a picture</html>",
    "--b--",
  ].join("\r\n");
  await arrive("prints@zulhacogroup.com", raw);
  await as("desk");
  const row = (await get(list.GET, { box: "prints" })).items[0],
    t = await get(thread.GET, { box: "prints", id: row.id }),
    [logo, fake] = t.messages[0].files;
  assert.ok(row.files && logo.picture && logo.view && !fake.picture && !fake.view);
  assert.equal(t.messages[0].text, "See");
  const page = await (
    await import("../../lib/mail.js")
  ).loadMailThread(
    { uid: "desk", email: "desk@x.com", assignments: [{ roleId: "sales_support", divisions: ["prints"] }] },
    "prints",
    row.id
  );
  const { html, head, held } = page.messages[0].design;
  assert.ok(!/script|onclick|cid:/.test(html) && html.includes(logo.view) && held === null);
  assert.match(head, /default-src 'none'; style-src 'unsafe-inline'; img-src https: 'self' data:/);
  // The app gets the same design; its picture is signed for that one picture, because its web view is not signed in.
  const seen = /src="([^"]+)"/.exec(t.messages[0].design.html)[1],
    shows = async (u) => (await picture.GET(new Request(u))).status;
  assert.equal(await shows(seen), 200);
  assert.equal(await shows(seen.replace("k=", "k=x")), 404);
  const open = async (u) => file.GET(new Request(`http://x${u}`));
  assert.equal((await open(logo.view)).headers.get("content-disposition"), 'inline; filename="logo.png"');
  assert.equal((await open(`${fake.url}&view=1`)).headers.get("content-type"), "application/octet-stream");
  await as("maker");
  assert.equal((await open(logo.view)).status, 403);

  await as("desk");
  assert.match((await post(upload.POST, { name: "run.exe", size: 5 })).error, /cannot be sent/);
  assert.match((await post(upload.POST, { name: "big.pdf", size: 16 * 1048576 })).error, /15 MB/);
  const up = await post(upload.POST, { name: "quote.pdf", size: 10, contentType: "application/pdf" });
  const send = {
    action: "send",
    box: "prints",
    to: "musa@client.com",
    subject: "Quote",
    body: "",
    files: [up.receipt],
  };
  assert.match((await post(act.POST, send)).error, /did not finish uploading/);
  store.set(up.url.replace("https://up/", ""), 10);
  assert.equal((await post(act.POST, send)).status, 200);
  assert.deepEqual(
    [outbox.at(-1).attachments[0].filename, outbox.at(-1).attachments[0].type],
    ["quote.pdf", "application/pdf"]
  );
  await as("ceo"); // someone else's receipt
  assert.match((await post(act.POST, send)).error, /expired/);
});

test("done, back, and the bin, which empties itself after a month", async () => {
  await as("desk");
  const id = (await get(list.GET, { box: "prints" })).items.find((x) => x.subject === "500 flyers").id;
  const has = async (view) => (await get(list.GET, { box: "prints", view })).items.some((x) => x.id === id);
  const move = (action) => post(act.POST, { action, box: "prints", id });
  await move("done");
  assert.deepEqual([await has("inbox"), await has("done"), await has("sent")], [false, true, true]);
  await move("bin");
  assert.deepEqual([await has("done"), await has("sent"), await has("bin")], [false, false, true]);
  await move("inbox");
  assert.deepEqual([await has("inbox"), await has("sent"), await has("bin")], [true, true, false]);
  await move("bin");
  await post(act.POST, { action: "send", box: "prints", thread: id, to: "musa@client.com", body: "Still there?" });
  assert.deepEqual([await has("sent"), await has("bin")], [true, false]); // an answer takes it out of the bin
  await move("bin");
  assert.equal(await emptyMailBins(Date.now() + 29 * 864e5), 0);
  assert.equal(await emptyMailBins(Date.now() + 31 * 864e5), 1);
  assert.ok(![...docs.keys()].some((k) => k.includes(id)));
});

test("a very large email is kept without its attachments", async () => {
  const raw = mime("p", { id: "big@client.com", subject: "Big", body: "Hello\r\n" + "x".repeat(WHOLE) });
  assert.deepEqual((await arrive("prints@zulhacogroup.com", raw)).forwarded, ["prints-gmail@x.com"]); // whole, in Gmail
  await as("desk");
  const id = (await get(list.GET, { box: "prints" })).items[0].id;
  assert.match((await get(thread.GET, { box: "prints", id })).messages[0].note, /attachments are in Gmail/);
});

test("a staff member's own address: given, used, renamed, and the CEO's once they have left", async () => {
  // The test's sign-in ids are emails.
  const uid = "halima@x.com",
    row = { email: uid, name: "Halima Yusuf", assignments: [{ roleId: "operations", divisions: ["prints"] }] },
    save = (x) => post(users.POST, { ...row, ...x });
  await person("maker2", "operations", ["prints"]);
  signIns.set(uid, true);
  await as("ceo");
  assert.match((await save({ mailName: "prints" })).error, /kept for the company/);
  assert.match((await save({ mailName: "h@lima" })).error, /small letters/);
  assert.equal((await save({ mailName: "Halima" })).status, 200);
  assert.match((await save({ email: "maker2@x.com", name: "Two", mailName: "halima" })).error, /is taken/);
  assert.deepEqual(await Promise.all(["a1", "a2"].map((u) => giveMailName("same", u))), [true, false]); // at once
  assert.equal(await giveMailName("halima", uid), true); // their own again
  assert.match((await save({ mailName: "" })).error, /not removed/);
  assert.equal((await save({})).status, 200); // an older app, which does not send it

  // Production cannot use the shared addresses, but reads their own.
  const got = await arrive("halima@zulhacogroup.com", mime("halima", { id: "h1@client.com", subject: "For Halima" }));
  assert.deepEqual([got.forwarded, got.rejected], [[], null]);
  const asHalima = async () =>
    (globalThis.__cookie = await signSession({ uid, email: uid, staff: true, mfa: "ok" }, 3600));
  await asHalima();
  const v = await get(list.GET);
  assert.deepEqual(
    [v.boxes.map((b) => b.address), v.items.map((m) => m.subject)],
    [["halima@zulhacogroup.com"], ["For Halima"]]
  );
  const send = { action: "send", box: uid, thread: v.items[0].id, to: "musa@client.com", body: "Thank you." };
  assert.equal((await post(act.POST, send)).status, 200);
  assert.deepEqual(outbox.at(-1).from, { email: "halima@zulhacogroup.com", name: "Halima Yusuf" });
  assert.equal((await post(act.POST, { ...send, box: "prints" })).status, 403);
  const told = () =>
    db()
      .collection("inbox")
      .get()
      .then((s) => s.docs.map((d) => d.data()).filter((n) => n.href.includes(encodeURI(uid)) || n.href.includes(uid)));
  assert.deepEqual(
    (await told()).map((n) => n.uid),
    [uid]
  );
  // Nobody else, the CEO included, while they work here.
  await as("ceo");
  assert.ok(!(await boxes()).includes(uid));
  assert.equal((await get(thread.GET, { box: uid, id: v.items[0].id })).status, 404);

  // A new name; the old one still reaches them.
  assert.equal((await save({ mailName: "halima.yusuf" })).status, 200);
  await arrive("halima@zulhacogroup.com", mime("halima", { id: "h2@client.com", subject: "Old name" }));
  await asHalima();
  assert.deepEqual((await get(list.GET)).boxes[0].address, "halima.yusuf@zulhacogroup.com");
  assert.equal((await get(list.GET)).items.length, 2);

  // They leave: no access from that moment, and the CEO takes over.
  await as("ceo");
  assert.equal((await save({ active: false })).status, 200);
  await arrive("halima.yusuf@zulhacogroup.com", mime("h", { id: "h3@client.com", subject: "After" }));
  assert.deepEqual((await told()).map((n) => n.uid).sort(), ["ceo", uid, uid]);
  assert.equal((await get(list.GET, { box: uid })).items.length, 3);
  await as("coo");
  assert.ok(!(await boxes()).includes(uid));
  await asHalima();
  assert.notEqual((await get(list.GET)).status, 200);
});

test("a staff address has no Gmail behind it, so what cannot be kept whole is refused", async () => {
  const big = await arrive("halima@zulhacogroup.com", mime("h", { id: "h4@client.com", body: "x".repeat(WHOLE) }));
  assert.match(big.rejected, /too large/);
  await assert.rejects(
    takeMail(
      { to: "halima@zulhacogroup.com", raw: new Response("x").body, forward: async () => assert.fail("forwarded") },
      process.env,
      async () => new Response("no", { status: 500 })
    ),
    /Try again later/
  );
});

test("the menu counts the emails not read, in the addresses that are theirs", async () => {
  const count = async () => (await get(inbox.GET, { count: "1" })).counts.mail;
  await as("desk");
  const before = await count();
  await arrive("prints@zulhacogroup.com", mime("p", { id: "n1@client.com", subject: "Count me" }));
  assert.equal(await count(), before + 1);
  const id = (await get(list.GET, { box: "prints" })).items[0].id;
  await post(act.POST, { action: "read", box: "prints", id });
  assert.equal(await count(), before);
  await as("maker");
  assert.equal(await count(), 0);
});

test("a very long design is kept as a file and still shown", async () => {
  const body = `<p>Hello</p><b>${"long ".repeat(130_000)}</b>`;
  await arrive(
    "prints@zulhacogroup.com",
    mime("p", { id: "long1@client.com", subject: "Long", extra: ["Content-Type: text/html"], body })
  );
  await as("desk");
  const row = (await get(list.GET, { box: "prints" })).items[0],
    m = (await get(thread.GET, { box: "prints", id: row.id })).messages[0];
  assert.equal(m.design.html, "file bytes"); // what the pretend storage holds
  assert.ok([...store.keys()].some((k) => k.endsWith("/page")) && m.note === null);
});

test("a director who signs in with another email connects their own address with a code sent to its Gmail", async () => {
  Object.assign(process.env, { RESEND_API_KEY: "x", EMAIL_FROM: "Zulhaco Group <contact@zulhacogroup.com>" });
  await person("boss", "ceo");
  await as("desk");
  assert.deepEqual((await get(list.GET)).claims, []);
  assert.match((await post(act.POST, { action: "claim", box: "thesalihutahir" })).error, /cannot be connected/);
  await as("cfo"); // has one already
  assert.deepEqual((await get(list.GET)).claims, []);

  await as("boss");
  const offered = (await get(list.GET)).claims.map((c) => c.id);
  assert.deepEqual(offered, ["thesalihutahir", "aikhaleel"]);
  assert.match((await post(act.POST, { action: "claim", box: "prints" })).error, /cannot be connected/);
  assert.equal((await post(act.POST, { action: "claim", box: "thesalihutahir" })).status, 200);
  assert.deepEqual(letters.at(-1).to, ["cfo@x.com"]);
  const code = letters.at(-1).subject.slice(0, 6),
    wrong = code === "000000" ? "111111" : "000000";
  assert.match((await post(act.POST, { action: "claimed", code: wrong })).error, /not right/);
  assert.ok(!(await boxes()).includes("thesalihutahir"));
  assert.equal((await post(act.POST, { action: "claimed", code: ` ${code}` })).status, 200);
  const v = await get(list.GET);
  assert.deepEqual([v.boxes[0].id, v.boxes[0].label, v.claims], ["thesalihutahir", "My inbox", []]);
  // It works once, and nobody else is offered that address.
  assert.match((await post(act.POST, { action: "claimed", code })).error, /new code/);
  await person("boss2", "ceo");
  await as("boss2");
  assert.deepEqual(
    (await get(list.GET)).claims.map((c) => c.id),
    ["aikhaleel"]
  );
  // Five wrong tries end a code.
  await post(act.POST, { action: "claim", box: "aikhaleel" });
  const right = letters.at(-1).subject.slice(0, 6);
  for (let i = 0; i < 5; i++) await post(act.POST, { action: "claimed", code: "x" });
  assert.match((await post(act.POST, { action: "claimed", code: right })).error, /new code/);
  // New emails are announced to whoever connected it.
  await arrive("thesalihutahir@zulhacogroup.com", mime("t", { id: "own9@client.com", subject: "For the boss" }));
  const told = (await db().collection("inbox").get()).docs
    .map((d) => d.data())
    .filter((n) => n.body === "For the boss");
  assert.deepEqual(
    told.map((n) => n.uid),
    ["boss"]
  );
});
