import { redirect } from "next/navigation";
import { adminUrl } from "@/lib/core/division-address.js";

export const dynamic = "force-dynamic";
/**
 * Where Firebase's own emails lead, once this address is set as the action URL in its email templates. We send our own
 * emails (api/account/email-link), so this only matters when Firebase has to stand in for us.
 */
export default async function Action({ searchParams }) {
  const q = (await searchParams) || {},
    one = (k) => (typeof q[k] === "string" ? q[k] : ""),
    code = encodeURIComponent(one("oobCode"));
  let from = "";
  try {
    from = new URL(one("continueUrl")).pathname;
  } catch {}
  if (one("mode") === "resetPassword")
    redirect(
      from.startsWith("/admin") ? adminUrl(`/admin/login/password?code=${code}`) : `/account/password?code=${code}`
    );
  if (one("mode") === "verifyEmail") redirect(`/account/confirm?code=${code}`);
  if (one("mode") === "signIn")
    redirect(`/account/verify?mode=signIn&oobCode=${code}&apiKey=${encodeURIComponent(one("apiKey"))}`);
  redirect("/account/login");
}
