import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

const fake = installFakeGoogle();
const { db, FieldValue, snap } = await import("../../lib/firebase-admin.js");

test("the data layer works against the Firestore stand-in", async () => {
  await db()
    .collection("things")
    .doc("a")
    .set({ n: 1, tags: ["x"], nested: { k: "v" } });
  assert.equal((await db().collection("things").doc("a").get()).data().n, 1);
  await db()
    .collection("things")
    .doc("a")
    .update({
      n: FieldValue.increment(4),
      tags: FieldValue.arrayUnion("y", "x"),
      "nested.k": "w",
      at: FieldValue.serverTimestamp(),
    });
  const d = snap(await db().collection("things").doc("a").get());
  assert.equal(d.n, 5);
  assert.deepEqual(d.tags, ["x", "y"]);
  assert.equal(d.nested.k, "w");
  assert.equal(typeof d.at, "number");
  await db().collection("things").doc("a").set({ gone: 1, keep: 2 });
  await db().collection("things").doc("a").update({ gone: FieldValue.delete() });
  assert.deepEqual((await db().collection("things").doc("a").get()).data(), { keep: 2 });
  await assert.rejects(() => db().collection("things").doc("a").create({ x: 1 }), /already exists/i);
  await db().collection("things").doc("b").set({ g: "q", rank: 2 });
  await db().collection("things").doc("c").set({ g: "q", rank: 1 });
  const rows = (await db().collection("things").where("g", "==", "q").orderBy("rank", "asc").limit(5).get()).docs.map(
    (x) => x.id
  );
  assert.deepEqual(rows, ["c", "b"]);
  const sub = db().collection("things").doc("b").collection("notes");
  await sub.add({ t: 1 });
  assert.equal((await sub.get()).size, 1);
  assert.equal((await db().collection("things").get()).size, 3); // sub-collection docs are not mixed in
});
