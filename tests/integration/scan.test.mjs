// Customers' files without a virus scanner: pictures open, documents open with a mark, and a wrong type never opens.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
delete process.env.SCAN_PROVIDER;
process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||= "test-bucket";
const bytes = {},
  google = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url?.url || url);
  if (!u.includes("storage.googleapis.com")) return google(url, opts);
  const name = Object.keys(bytes).find((n) => u.includes(encodeURIComponent(n)));
  if (opts.method === "DELETE") return new Response(null, { status: 204 });
  if (opts.method === "POST") return Response.json({ done: true });
  return name ? new Response(bytes[name]) : new Response("", { status: 404 });
};
const { db } = await import("../../lib/firebase-admin.js");
const { processFile } = await import("../../lib/scan.js");
const { shapeChat } = await import("../../lib/chat.js");

const file = async (id, name, body) => {
  bytes[`quarantine/${id}`] = body;
  await db()
    .collection("files")
    .doc(id)
    .set({ requestId: "r1", path: `quarantine/${id}`, name, status: "pending", source: "customer" });
  await processFile(id);
  return (await db().collection("files").doc(id).get()).data();
};

test("a PDF opens with a mark; a picture opens without one; a disguised file is refused", async () => {
  const pdf = await file("a", "wording.pdf", "%PDF-1.7 hello");
  assert.equal(pdf.status, "clean");
  assert.equal(pdf.unscanned, true);
  const png = await file("b", "logo.png", Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"));
  assert.equal(png.status, "clean");
  assert.equal(png.unscanned, undefined);
  assert.equal((await file("c", "bill.pdf", "MZ this is a program")).status, "rejected");
});

test("only staff are told that a file was not scanned", () => {
  const msgs = [
      { id: "m", at: 1, by: "customer", visibility: "customer", body: "", files: [{ id: "a", name: "wording.pdf" }] },
    ],
    files = [{ id: "a", status: "clean", unscanned: true }];
  assert.equal(shapeChat(msgs, files, "staff")[0].files[0].unscanned, true);
  assert.equal(shapeChat(msgs, files, "customer")[0].files[0].unscanned, undefined);
});
