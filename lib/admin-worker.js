"use client";
// The admin's service worker: saved pages for a weak connection, and notifications. On admin.zulhacogroup.com it looks
// after the whole address; anywhere else only /admin/.
import { isAdminHost } from "./core/division-address.js";
import { post } from "./api-client.js";

export const adminScope = () => (isAdminHost(window.location.hostname) ? "/" : "/admin/");

export async function startAdminWorker() {
  const scope = adminScope(),
    reg = await navigator.serviceWorker.register("/admin-sw.js", { scope });
  if (scope === "/") await replaceOld(reg);
  return reg;
}

/** For a few hours on 28 December 2026 the admin address had /admin/ in its paths, with a worker for those only. Its
 *  notifications move to the new one, so nobody has to turn them on again or gets them twice. */
async function replaceOld(reg) {
  const old = (await navigator.serviceWorker.getRegistrations()).find((r) => new URL(r.scope).pathname === "/admin/");
  if (!old) return;
  const sub = await old.pushManager?.getSubscription();
  if (sub) {
    await navigator.serviceWorker.ready;
    const next = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: sub.options.applicationServerKey,
    });
    await post("/api/push", { action: "on", subscription: next.toJSON() });
    await post("/api/push", { action: "off", endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
  await old.unregister();
}
