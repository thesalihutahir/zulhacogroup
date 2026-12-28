import { adminAuth } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, sameOrigin, siteUrl } from "@/lib/api";
import { overLimit } from "@/lib/rate-limit";
import { sendLetter } from "@/lib/email";
import { confirmEmail, resetPassword, signInLink } from "@/lib/core/email-letters.js";
import { confirmUrl, passwordUrl, signInUrl } from "@/lib/account-links";
import { insidePath } from "@/lib/inside-path";
import { isTestEmail } from "@/lib/testdata";

// The sign-in, confirm and new-password emails, for the website and the Android app. Firebase makes the link; we send it,
// in our own design and from our own address. When this answers 503 the page asks Firebase to send its own instead.
const HOUR = 3600000;

export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "email-link", 10, 10 * 60000))
    return bad("Too many attempts. Try again in a few minutes.", 429);
  const b = await readJson(req),
    kind = b?.kind;
  if (!["signin", "confirm", "reset"].includes(kind)) return bad("Unknown request");
  let email = String(b.email || "")
      .trim()
      .toLowerCase(),
    name = "";
  if (kind === "confirm") {
    // Only the person who has just typed the password may ask for this one.
    try {
      const who = await adminAuth().verifyIdToken(b.idToken);
      email = String(who.email || "").toLowerCase();
      name = who.name || "";
    } catch {
      return bad("Sign in again.", 401);
    }
  }
  if (email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email))
    return bad("Enter a valid email address.");
  if (await overLimit(`email-link:${email}`, 5, HOUR))
    return bad(
      "We already sent several emails to this address. Check your inbox and spam, or try again in an hour.",
      429
    );

  const next = insidePath(b.next),
    auth = adminAuth();
  try {
    let mail;
    if (kind === "signin") {
      const back = new URL("/account/verify", siteUrl()).href;
      mail = signInLink({ href: signInUrl(await auth.generateSignInWithEmailLink(email, back)) });
    } else if (kind === "confirm")
      mail = confirmEmail({ name, href: confirmUrl(await auth.generateEmailVerificationLink(email), next) });
    else {
      let link;
      try {
        link = await auth.generatePasswordResetLink(email);
      } catch (e) {
        // Nobody with that address: the answer is the same, so it does not tell who has an account.
        if (/EMAIL_NOT_FOUND|USER_NOT_FOUND/.test(e.message)) return json({ ok: true });
        throw e;
      }
      mail = resetPassword({ email, href: passwordUrl(link, { staff: b.staff === true, next }) });
    }
    const r = await sendLetter({ to: email, event: `account.${kind}`, ...mail });
    if (r.status === "sent" || isTestEmail(email)) return json({ ok: true });
    throw new Error(r.status || "not sent");
  } catch (e) {
    console.error("email link", kind, e.message);
    return bad("We could not send the email.", 503);
  }
}
