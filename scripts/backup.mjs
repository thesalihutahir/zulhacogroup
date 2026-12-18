// Full export of your Firestore data to JSON files on THIS computer.
//   npm run backup
// Needs FIREBASE_SERVICE_ACCOUNT_JSON (same as the seed script). The files contain personal and financial data:
// store them encrypted and out of GitHub (the backups/ folder is git-ignored).
import { initializeApp, cert, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { mkdirSync, writeFileSync, appendFileSync, existsSync, readFileSync } from "fs";

const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
initializeApp({
  credential: raw
    ? cert(JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString()))
    : applicationDefault(),
});
const db = getFirestore(),
  dir = `backups/${new Date().toISOString().slice(0, 10)}`;
mkdirSync(dir, { recursive: true });
if (!existsSync(".gitignore") || !readFileSync(".gitignore", "utf8").includes("backups/"))
  appendFileSync(".gitignore", "\nbackups/\n");

const plain = (v) =>
  JSON.parse(
    JSON.stringify(v, (k, x) =>
      x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x
    )
  );
async function dump(col, path) {
  const rows = [];
  for (const d of (await col.get()).docs) {
    rows.push({ id: d.id, data: plain(d.data()) });
    for (const sub of await d.ref.listCollections()) await dump(sub, `${path}__${d.id}__${sub.id}`);
  }
  writeFileSync(`${dir}/${path}.json`, JSON.stringify(rows, null, 1));
  console.log(`${path}: ${rows.length}`);
}
for (const col of await db.listCollections()) await dump(col, col.id);
console.log(`\nBackup written to ${dir}/`);
