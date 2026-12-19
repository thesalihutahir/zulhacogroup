import { bucket, db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, limited, sameOrigin } from "@/lib/api";
import { getSession, getStaff } from "@/lib/session";
import { customerId } from "@/lib/customers";
import { AVATAR_MAX_BYTES, imageType, avatarPath } from "@/lib/core/avatar.js";

/** The record that holds this person's picture: staff by uid, customers by email. */
async function owner() {
  const s = await getSession();
  if (!s?.uid) return null;
  if (s.staff === true) {
    const st = await getStaff();
    return st ? { uid: st.uid, ref: db().collection("staff").doc(st.uid) } : null;
  }
  if (!s.email) return null;
  return { uid: s.uid, ref: db().collection("customers").doc(customerId(s.email)) };
}

/** Upload or replace your own profile picture. Body: the image bytes (JPEG, PNG or WebP, already resized). */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "avatar", 10, 10 * 60000)) return bad("Too many uploads. Try again shortly.", 429);
  const me = await owner();
  if (!me) return bad("Please sign in again.", 401);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.length) return bad("Choose a picture.");
  if (bytes.length > AVATAR_MAX_BYTES) return bad("That picture is too large.");
  const type = imageType(bytes);
  if (!type) return bad("Use a JPEG, PNG or WebP picture.");
  await bucket().file(avatarPath(me.uid)).save(bytes, { contentType: type });
  const photo = `/api/avatar/${me.uid}?v=${Date.now()}`;
  await me.ref.set({ photo, photoUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return json({ ok: true, photo });
}

/** Remove your uploaded picture (your Google photo, if any, shows again). */
export async function DELETE() {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  const me = await owner();
  if (!me) return bad("Please sign in again.", 401);
  await bucket()
    .file(avatarPath(me.uid))
    .delete({ ignoreNotFound: true })
    .catch(() => {});
  await me.ref.set({ photo: null }, { merge: true });
  return json({ ok: true });
}
