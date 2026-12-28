import "server-only";
import { db, bucket, FieldValue } from "./firebase-admin";
import { ALLOWED_EXT, MAX_FILE_BYTES } from "./constants";
import { safeName } from "./format";
import { pictureType } from "./core/chat.js";

const ext = (n) => (String(n).split(".").pop() || "").toLowerCase();
const starts = (b, s) => b.subarray(0, s.length).toString("latin1") === s;

/** Cheap local checks before any external scan: extension allow-list, magic bytes, SVG script blocking. */
export function precheck(buf, name) {
  const e = ext(name);
  if (!ALLOWED_EXT.includes(e) && e !== "webp") return "File type not allowed";
  if (buf.length === 0 || buf.length > MAX_FILE_BYTES) return "File size not allowed";
  const ok = {
    pdf: () => starts(buf, "%PDF"),
    png: () => starts(buf, "\x89PNG"),
    jpg: () => starts(buf, "\xFF\xD8"),
    jpeg: () => starts(buf, "\xFF\xD8"),
    webp: () => pictureType(buf) === "image/webp",
    zip: () => starts(buf, "PK"),
    docx: () => starts(buf, "PK"),
    psd: () => starts(buf, "8BPS"),
    ai: () => starts(buf, "%PDF") || starts(buf, "%!PS"),
    svg: () => {
      const t = buf.toString("utf8");
      return /<svg/i.test(t) && !/<script|on\w+\s*=|javascript:|<foreignObject/i.test(t);
    },
  }[e];
  return ok && ok() ? null : "File content does not match its type";
}

export const scannerOn = () => (process.env.SCAN_PROVIDER || "none") !== "none";

async function externalScan(buf, name) {
  const p = process.env.SCAN_PROVIDER || "none";
  if (p === "cloudmersive") {
    const fd = new FormData();
    fd.append("inputFile", new Blob([buf]), name);
    const r = await fetch("https://api.cloudmersive.com/virus/scan/file", {
      method: "POST",
      headers: { Apikey: process.env.CLOUDMERSIVE_API_KEY || "" },
      body: fd,
    });
    if (!r.ok) throw new Error("scan http " + r.status);
    const j = await r.json();
    return j.CleanResult === true ? "clean" : j.CleanResult === false ? "infected" : "error";
  }
  // No provider configured: a real picture can be opened (it is only ever shown as a picture, so it cannot run);
  // documents that match their type open for staff with a "not virus-scanned" note (decided 28 Dec 2026).
  return pictureType(buf) ? "clean" : "unscanned";
}

/** Scan one quarantined file; promote it to files/ only when clean. */
export async function processFile(fileId) {
  const ref = db().collection("files").doc(fileId);
  const d = await ref.get();
  if (!d.exists || d.data().status !== "pending") return d.data()?.status;
  const f = d.data();
  const gcs = bucket().file(f.path);
  try {
    const [buf] = await gcs.download();
    const bad = precheck(buf, f.name);
    if (bad) {
      await gcs.delete({ ignoreNotFound: true });
      await ref.update({ status: "rejected", reason: bad });
      return "rejected";
    }
    const res = await externalScan(buf, f.name);
    if (res === "infected") {
      await gcs.delete({ ignoreNotFound: true });
      await ref.update({ status: "infected" });
      return "infected";
    }
    if (!["clean", "unscanned"].includes(res)) {
      await ref.update({ attempts: FieldValue.increment(1), lastCheckedAt: FieldValue.serverTimestamp() });
      return "pending";
    }
    // Chat files already sit where nobody but the server can reach them.
    const dest = f.chat ? f.path : `files/${f.requestId}/${fileId}-${safeName(f.name)}`;
    if (dest !== f.path) {
      await gcs.copy(bucket().file(dest));
      await gcs.delete({ ignoreNotFound: true });
    }
    await ref.update({
      status: "clean",
      path: dest,
      scannedAt: FieldValue.serverTimestamp(),
      ...(res === "unscanned" ? { unscanned: true } : {}),
    });
    return "clean";
  } catch (e) {
    console.error("scan error", fileId, e.message);
    await ref.update({ attempts: FieldValue.increment(1), lastError: String(e.message).slice(0, 200) }).catch(() => {});
    return "pending";
  }
}
export async function processPendingFor(requestId) {
  const s = await db().collection("files").where("requestId", "==", requestId).get();
  for (const d of s.docs) if (d.data().status === "pending") await processFile(d.id);
}
