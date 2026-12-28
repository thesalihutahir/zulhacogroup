import { bad } from "@/lib/api";
import { bucket } from "@/lib/firebase-admin";
import { mailPicture } from "@/lib/mail";

export const dynamic = "force-dynamic";
const PICTURE = /^image\/(png|jpeg|webp|gif)$/;

/** A picture inside an email, for the app's view of it, which has no session: ?k= is signed for this one picture and
 *  lasts a day. */
export async function GET(req) {
  const f = await mailPicture(new URL(req.url).searchParams.get("k"));
  if (!f) return bad("Not found", 404);
  const res = await bucket().file(f.path).stream(),
    type = res.headers.get("content-type") || "";
  if (!res.ok || !PICTURE.test(type)) return bad("Not found", 404);
  return new Response(res.body, {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
