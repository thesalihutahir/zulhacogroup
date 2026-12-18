import { json, bad, readJson, limited, trackUrl, loadRequestByRef, sameOrigin } from "@/lib/api";
import { sendEmail, wrap, button } from "@/lib/email";

// Lost your link? Enter your reference number and email. We email the secure link to that address.
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "track", 6, 10 * 60000)) return bad("Too many attempts. Try again later.", 429);
  const b = await readJson(req);
  const ref = String(b?.ref || "")
    .trim()
    .toUpperCase();
  const email = String(b?.email || "")
    .trim()
    .toLowerCase();
  if (!ref || !email) return bad("Enter your reference number and email.");
  const r = await loadRequestByRef(ref);
  if (r && r.customerEmail === email) {
    await sendEmail({
      to: email,
      event: "track.link",
      subject: `Your tracking link for ${ref}`,
      html: wrap("Track your request", button(trackUrl(r), "Open tracking page")),
    });
  }
  return json({ ok: true }); // same answer either way, so references cannot be probed
}
