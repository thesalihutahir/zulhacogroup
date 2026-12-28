import { post } from "./api-client";

/**
 * Asks our server to email a sign-in ("signin"), confirm ("confirm") or new-password ("reset") link in our own design.
 * If the server cannot send it, `firebase` sends Firebase's plain one, so nobody is locked out by a mail problem.
 */
export async function emailLink(kind, fields, firebase) {
  try {
    await post("/api/account/email-link", { kind, ...fields });
  } catch (e) {
    if (e.status && e.status < 500) throw e;
    await firebase();
  }
}
