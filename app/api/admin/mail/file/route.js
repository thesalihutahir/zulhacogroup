import { bad, staffGuard } from "@/lib/api";
import { bucket } from "@/lib/firebase-admin";
import { safeName } from "@/lib/format";
import { mailFile } from "@/lib/mail";
import { draftFile } from "@/lib/mail-send";

export const dynamic = "force-dynamic";
const PICTURE = /^image\/(png|jpeg|webp|gif)$/;

/** An attachment (?box&thread&msg&n, or of a draft ?draft&key), streamed through the server. ?view=1 shows a picture in the page; everything else is a download. */
export async function GET(req) {
  const g = await staffGuard("mail:open");
  if (g.error) return g.error;
  const q = new URL(req.url).searchParams,
    f = await (q.has("draft") ? draftFile : mailFile)(g.staff, Object.fromEntries(q));
  if (!f) return bad("File not available", 404);
  const res = await bucket().file(f.path).stream();
  if (!res.ok) return bad("File unavailable", 404);
  const type = res.headers.get("content-type") || "",
    picture = f.picture && PICTURE.test(type);
  return new Response(res.body, {
    headers: {
      "Content-Type": picture ? type : "application/octet-stream",
      "Content-Disposition": `${picture && q.has("view") ? "inline" : "attachment"}; filename="${safeName(f.name)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
