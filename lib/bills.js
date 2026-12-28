import "server-only";
import { db, bucket, FieldValue } from "./firebase-admin";

/** Keeps the photo or PDF of a bill with the record it belongs to. Returns { id, name }, or null when there is none. */
export async function keepBill(staff, scope, id, bill) {
  if (!bill?.path) return null;
  if (!String(bill.path).startsWith(`staff/${staff.uid}/`)) throw new Error("Add the bill again.");
  const [exists] = await bucket().file(bill.path).exists();
  if (!exists) throw new Error("The bill did not finish uploading. Add it again.");
  const name = String(bill.name || "bill").slice(0, 200);
  const f = await db().collection("files").add({
    kind: "record",
    scope,
    requestId: id,
    ref: scope,
    path: bill.path,
    name,
    status: "clean",
    visibility: "internal",
    source: "staff",
    uploadedBy: staff.uid,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { id: f.id, name };
}
