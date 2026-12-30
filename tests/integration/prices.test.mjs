// The price list: a director types the price, everyone who quotes sees it, and only those who set prices see our cost.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { db, snap } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const save = await import("../../app/api/admin/pricing/route.js");
const list = await import("../../app/api/app/pricing/route.js");
const work = await import("../../app/api/app/price/route.js");
const guide = await import("../../app/api/requests/price/route.js");
const jobs = await import("../../app/api/admin/jobs/route.js");
const { can } = await import("../../lib/rbac.js");

const people = { boss: "cfo", ada: "sales_support" };
for (const [uid, roleId] of Object.entries(people))
  await db()
    .collection("staff")
    .doc(uid)
    .set({ email: `${uid}@x.com`, name: uid, active: true, assignments: [{ roleId, divisions: ["prints"] }] });
const as = async (uid) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
const call = async (h, body) => {
  const r = await h(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({}),
  });
  return { status: r.status, ...(await r.json()) };
};
const get = async () => {
  const r = await list.GET();
  return { status: r.status, ...(await r.json()) };
};
const banner = {
  name: "Flex banner",
  division: "prints",
  sold: "size",
  cost: "210",
  prices: [
    { from: "1", each: "300" },
    { from: "100", each: "270.50" },
    { from: "", each: "" },
  ],
  options: [{ label: "Eyelets", price: "1,000" }],
  online: true,
};
let id;

test("an item is saved as typed, by size, with bigger orders and extras", async () => {
  await as("boss");
  const r = await call(save.POST, { action: "item.save", item: banner });
  assert.equal(r.status, 200, r.error);
  id = r.id;
  const it = snap(await db().collection("priceItems").doc(id).get());
  assert.deepEqual(
    [it.sold, it.cost, it.prices, it.options, it.online],
    [
      "size",
      210,
      [
        { from: 1, each: 300 },
        { from: 100, each: 270.5 },
      ],
      [{ label: "Eyelets", price: 1000 }],
      true,
    ]
  );
  assert.match((await call(save.POST, { action: "item.save", item: { ...banner, name: "" } })).error, /name/);
  assert.match((await call(save.POST, { action: "item.save", item: { ...banner, prices: [] } })).error, /price/);
});

test("an app from before the change is told to update, and nothing is lost", async () => {
  const old = await call(save.POST, { action: "item.save", id, form: { name: "Flex banner", materialPerUnit: "5" } });
  assert.deepEqual([old.status, old.error], [409, "Update the app to change prices."]);
  assert.equal((await call(save.POST, { action: "rules.save", rulesForm: { floorPct: "1" } })).status, 409);
  assert.equal((await db().collection("priceItems").doc(id).get()).data().cost, 210);
});

test("an item from the old price list keeps its price, and loses its costs once saved", async () => {
  await db()
    .collection("priceItems")
    .doc("old")
    .set({ name: "Sticker", division: "prints", materialPerUnit: 100, active: true });
  const shown = (await get()).items.find((x) => x.id === "old");
  assert.ok(shown.prices[0].each >= 143);
  const r = await call(save.POST, { action: "item.save", id: "old", item: shown });
  assert.equal(r.status, 200, r.error);
  const it = (await db().collection("priceItems").doc("old").get()).data();
  assert.equal(it.prices[0].each, shown.prices[0].each);
  assert.ok(!("materialPerUnit" in it));
});

test("one rule changes alone, and the others stay", async () => {
  const r = await call(save.POST, { action: "rules.save", rules: { urgentPct: 50 } });
  assert.equal(r.status, 200, r.error);
  const rows = (await get()).rules.flatMap((g) => g.rows);
  assert.deepEqual([rows.length, rows.find((x) => x.key === "urgentPct").shown], [7, "+50%"]);
  assert.equal(rows.find((x) => x.key === "depositPct").shown, "70%");
  assert.equal((await call(save.POST, { action: "rules.save", rules: { depositPct: 400 } })).status, 400);
});

test("the front desk works out a banner, sells it, and never sees what it costs us", async () => {
  await as("ada");
  assert.ok(
    !can(
      { active: true, assignments: [{ roleId: "sales_support", divisions: ["prints"] }] },
      "quotes:pricing",
      "prints"
    )
  );
  const l = await get();
  assert.equal(l.status, 200);
  assert.ok(l.items.length && l.items.every((x) => !("cost" in x)));
  assert.equal((await call(save.POST, { action: "item.save", item: banner })).status, 403);
  assert.equal((await call(save.POST, { action: "item.delete", id })).status, 403);
  assert.equal((await call(save.POST, { action: "rules.save", rules: { urgentPct: 1 } })).status, 403);

  const p = await call(work.POST, { itemId: id, qty: 2, options: [0], size: { w: 6, h: 4 } });
  assert.equal(p.view.total, "₦16,400"); // 48 sq ft at ₦300, and eyelets on both
  assert.match(p.lines[0].description, /Flex banner, 6 × 4 ft, Eyelets/);
  const sold = await call(jobs.POST, {
    next: "pay",
    division: "prints",
    contact: { name: "Amina Bello", phone: "0803 000 0142" },
    items: [{ description: "x", qty: 2, unitPrice: 8200, priceItemId: id, options: [0], size: { w: 6, h: 4 } }],
    deadline: "2027-12-30",
  });
  assert.equal(sold.status, 200, sold.error);
  assert.equal(sold.owed, 16400);
  const cut = await call(jobs.POST, {
    next: "pay",
    division: "prints",
    contact: { name: "Amina Bello", phone: "0803 000 0142" },
    items: [{ description: "x", qty: 2, unitPrice: 8000, priceItemId: id, options: [0], size: { w: 6, h: 4 } }],
    deadline: "2027-12-30",
  });
  assert.match(cut.error, /below the price list/);
});

test("a customer's guide price takes a size, and only for what is sold online", async () => {
  assert.equal((await call(guide.POST, { item: id, qty: 2, size: { w: 6, h: 4 } })).total, 14400);
  assert.equal((await call(guide.POST, { item: id, qty: 2 })).total, null); // no size yet
  await db().collection("priceItems").doc(id).set({ online: false }, { merge: true });
  assert.equal((await call(guide.POST, { item: id, qty: 2, size: { w: 6, h: 4 } })).total, null);
});

test("sample pictures and the website page they show on; an older app leaves both alone", async () => {
  await as("boss");
  const url = (n) =>
    `https://firebasestorage.googleapis.com/v0/b/${process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET}/o/public%2Fproducts%2F${n}?alt=media`;
  const item = { ...banner, name: "Paper bag", group: "packaging", images: [url("a.webp"), url("b.webp")] };
  assert.match(
    (await call(save.POST, { action: "item.save", item: { ...item, group: "nowhere" } })).error,
    /where customers find it/
  );
  assert.equal(
    (await call(save.POST, { action: "item.save", item: { ...item, images: ["https://evil.example/x.png"] } })).status,
    400
  );
  const r = await call(save.POST, { action: "item.save", item });
  assert.equal(r.status, 200, r.error);
  assert.ok((await get()).groups.prints.some((g) => g.slug === "packaging"));
  assert.equal(
    (await call(save.POST, { action: "item.save", id: r.id, item: { ...banner, name: "Bag" } })).status,
    200
  );
  const it = snap(await db().collection("priceItems").doc(r.id).get());
  assert.deepEqual([it.name, it.group, it.images], ["Bag", "packaging", item.images]);
});
test("home page pictures: only our own uploads, only by people who publish the website", async () => {
  const pictures = await import("../../app/api/admin/site-pictures/route.js");
  const url = `https://firebasestorage.googleapis.com/v0/b/${process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET}/o/public%2Fsite%2Fa.webp?alt=media`;
  await as("ada");
  assert.equal((await call(pictures.POST, { id: "prints-1", url })).status, 403);
  await db()
    .collection("staff")
    .doc("web")
    .set({
      email: "web@x.com",
      active: true,
      assignments: [{ roleId: "ceo", divisions: [] }],
    });
  await as("web");
  assert.equal((await call(pictures.POST, { id: "prints-1", url: "https://evil.example/x.png" })).status, 400);
  assert.equal((await call(pictures.POST, { id: "nothing", url })).status, 404);
  const r = await call(pictures.POST, { id: "prints-1", url });
  assert.equal(r.status, 200, r.error);
  assert.equal(snap(await db().collection("settings").doc("main").get()).pictures["prints-1"], url);
});
