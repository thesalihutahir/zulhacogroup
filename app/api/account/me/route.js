import { accountHolder } from "@/lib/account-data";
import { json } from "@/lib/api";

/** Who is signed in as a customer, for the public pages' header (those pages are the same saved copy for everyone). */
export async function GET() {
  const me = await accountHolder();
  const res = json({ me: me && { first: me.first, email: me.email, photo: me.photo } });
  res.headers.set("cache-control", "private, no-store");
  return res;
}
