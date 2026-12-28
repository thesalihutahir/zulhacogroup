import { readNote, writeNote } from "./shared-note.js";

// A small note on this device that a customer is signed in, so the public pages (which are the same saved copy for
// everyone) can say "My account" instead of "Sign in". It opens nothing: every account page checks the real session.
const KEY = "zg_account";

export const rememberSignedIn = (on) => writeNote(KEY, on ? "1" : null, 180);
export const seemsSignedIn = () => readNote(KEY) === "1";
