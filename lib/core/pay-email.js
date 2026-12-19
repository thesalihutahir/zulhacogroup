/** Paystack refuses addresses on reserved test domains (such as the @zulhaco.test logins), which stopped every
 *  payment from a test account. For those only, Paystack gets the company inbox with a tag; our own records keep
 *  the real address. */
const RESERVED = /@[^@\s]+\.(test|example|invalid|localhost|local)$/i;
export function safePaystackEmail(email, inbox) {
  const e = String(email || "").trim();
  if (!RESERVED.test(e) || !inbox) return e;
  const tag =
    e
      .split("@")[0]
      .replace(/[^a-z0-9]/gi, "")
      .slice(0, 20) || "test";
  const [user, domain] = String(inbox).split("@");
  return `${user}+${tag}@${domain}`;
}
