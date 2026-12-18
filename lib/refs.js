import "server-only";
import { db } from "./firebase-admin";
import { DIVISION_CODES } from "./constants";

/** ZG-<division code>-<year>-<sequence>, e.g. ZG-PR-2026-0001 (transactional counter). */
export async function nextRef(division) {
  const code = DIVISION_CODES[division] || "GR";
  const year = new Date(Date.now() + 3600000).getUTCFullYear();
  const ref = db().collection("counters").doc(`${code}-${year}`);
  const n = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const next = (s.exists ? s.data().n : 0) + 1;
    tx.set(ref, { n: next });
    return next;
  });
  return `ZG-${code}-${year}-${String(n).padStart(4, "0")}`;
}

/** PO-<year>-<sequence> for purchase orders. */
export async function nextPo() {
  const year = new Date(Date.now() + 3600000).getUTCFullYear();
  const ref = db().collection("counters").doc(`PO-${year}`);
  const n = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const next = (s.exists ? s.data().n : 0) + 1;
    tx.set(ref, { n: next });
    return next;
  });
  return `PO-${year}-${String(n).padStart(4, "0")}`;
}
