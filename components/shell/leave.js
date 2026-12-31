"use client";
import { signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { mainUrl } from "@/lib/core/division-address.js";
import { rememberSignedIn } from "@/lib/signed-in";
import { useDialogs } from "@/components/ui/feedback";

// Signing out always asks first, for customers and staff (founders, 31 Dec 2026).
const ask = (dialogs, message, danger = false) =>
  dialogs.confirm({ title: "Sign out?", message, confirmLabel: "Sign out", cancelLabel: "Stay signed in", danger });

/** Sign a customer out of their account. */
export function useLeaveAccount() {
  const dialogs = useDialogs();
  return async () => {
    if (!(await ask(dialogs, "You will need to sign in again to see your jobs, quotes and invoices."))) return;
    await fetch("/api/session", { method: "DELETE" });
    rememberSignedIn(false);
    try {
      await signOut(fbAuth());
    } catch {}
    window.location.assign(mainUrl("/"));
  };
}

/** Sign out of the admin, after asking. What was saved offline and not sent yet would be lost, so the question says so. */
export function useLeaveAdmin() {
  const dialogs = useDialogs();
  return async () => {
    let n = 0;
    try {
      n = (await (await import("@/lib/offline/outbox")).listOutbox()).length;
    } catch {}
    const lost =
      n === 1
        ? "1 action saved offline has not been sent yet. Signing out deletes it."
        : `${n} actions saved offline have not been sent yet. Signing out deletes them.`;
    if (await ask(dialogs, n ? lost : "You will need to sign in again to use the admin on this device.", n > 0))
      await leave();
  };
}

/** Saved pages and unsent actions belong to this person, so they leave the device too. */
async function leave() {
  try {
    await (await import("@/lib/offline/outbox")).clearOutbox();
  } catch {}
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k.endsWith("-pages")).map((k) => caches.delete(k)));
  } catch {}
  await fetch("/api/session?side=staff", { method: "DELETE" });
  try {
    await signOut(fbAuth("staff"));
    // Staff who signed in before the two sides were separated are still held in the customer app: end that too,
    // but never a customer's own sign-in.
    const old = fbAuth();
    await old.authStateReady();
    if ((await old.currentUser?.getIdTokenResult())?.claims.staff === true) await signOut(old);
  } catch {}
  window.location.assign("/admin/login");
}
