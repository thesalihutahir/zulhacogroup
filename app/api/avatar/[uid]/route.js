import { bucket } from "@/lib/firebase-admin";
import { getCustomer, getStaffSession } from "@/lib/session";
import { avatarPath } from "@/lib/core/avatar.js";

/** Serves an uploaded profile picture. Staff can see everyone's (directory, accounts); a customer only their own. */
export async function GET(_req, { params }) {
  const { uid } = await params;
  // A picture can be asked for from either side, and one browser may be signed in to both.
  if (!(await getStaffSession()) && (await getCustomer())?.uid !== uid)
    return new Response("Not found", { status: 404 });
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return new Response("Not found", { status: 404 });
  const r = await bucket().file(avatarPath(uid)).stream();
  if (!r.ok) return new Response("Not found", { status: 404 });
  const type = r.headers.get("content-type") || "";
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return new Response("Not found", { status: 404 });
  return new Response(r.body, {
    headers: {
      "Content-Type": type,
      // The URL carries a version (?v=), so a new upload is a new URL; old ones may be cached for a day.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
