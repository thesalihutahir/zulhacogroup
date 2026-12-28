import "server-only";
import { adminUrl } from "./core/division-address.js";

// Firebase makes the secret in each account link; the page it opens is ours, never Firebase's own.
const site = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const open = (path, params) => {
  const u = new URL(path, site());
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.href;
};
/** The secret inside one of Firebase's links. */
const secret = (link) => new URL(link).searchParams.get("oobCode");

/** Where a new password is chosen. `staff`: the admin's page. `first`: someone who never had one. */
export const passwordUrl = (link, { staff = false, first = false, next } = {}) =>
  open(staff ? adminUrl("/admin/login/password") : "/account/password", {
    code: secret(link),
    first: first ? "1" : "",
    next,
  });
export const confirmUrl = (link, next) => open("/account/confirm", { code: secret(link), next });
/** The sign-in link, with the three things Firebase's own code reads from the address. */
export const signInUrl = (link) =>
  open("/account/verify", {
    mode: "signIn",
    oobCode: secret(link),
    apiKey: new URL(link).searchParams.get("apiKey") || process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  });
