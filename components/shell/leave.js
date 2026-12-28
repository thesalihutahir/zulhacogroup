"use client";
import { signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";

/** Sign out of the admin. Saved pages and unsent actions belong to this person, so they leave the device too. */
export async function leave() {
  try {
    const { listOutbox, clearOutbox } = await import("@/lib/offline/outbox");
    const n = (await listOutbox()).length;
    if (
      n &&
      !window.confirm(`${n} action${n > 1 ? "s" : ""} saved offline have not been sent yet. Sign out and discard them?`)
    )
      return;
    await clearOutbox();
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
