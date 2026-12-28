// A small note on this device that a customer is signed in, so the public pages (which are the same saved copy for
// everyone) can say "My account" instead of "Sign in". It opens nothing: every account page checks the real session.
const KEY = "zg_account";

export function rememberSignedIn(on) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {}
}
export function seemsSignedIn() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
