// Small notes kept on this device (light or dark, where a visitor came from, "a customer is signed in"). Each web
// address has its own localStorage, so these are cookies that zulhacogroup.com and every division's address can read.
// Nothing secret goes in them. Notes saved before 28 December 2026 are in localStorage and are still read.
import { isOurHost } from "./core/division-address.js";

const base = () => new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").hostname;
const scope = () => {
  const b = base();
  return `; path=/; samesite=lax${b.includes(".") && isOurHost(location.hostname) ? `; domain=${b}` : ""}${location.protocol === "https:" ? "; secure" : ""}`;
};

export function readNote(key) {
  try {
    const c = document.cookie.split("; ").find((x) => x.startsWith(`${key}=`));
    return c ? decodeURIComponent(c.slice(key.length + 1)) : localStorage.getItem(key);
  } catch {
    return null;
  }
}
/** Saves a note for `days`, or removes it when `value` is null. */
export function writeNote(key, value, days = 365) {
  try {
    document.cookie = `${key}=${value === null ? "" : encodeURIComponent(value)}; max-age=${value === null ? 0 : days * 86400}${scope()}`;
    localStorage.removeItem(key);
  } catch {}
}
