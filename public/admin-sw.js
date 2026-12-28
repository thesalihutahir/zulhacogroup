// Zulhaco Admin service worker (scope: see lib/admin-worker.js). Makes the admin installable and usable through network failures:
//  - the app shell (scripts, styles, fonts, icons) is kept on the device;
//  - admin pages load fresh when online and fall back to their last saved copy when not;
//  - actions taken offline are kept by the page's outbox (IndexedDB) and sent on reconnect.
// Saved pages are this signed-in person's data: they are wiped on sign-out and never shared between accounts.
// The admin moved to admin.zulhacogroup.com (28 December 2026). The copy of this file a browser kept for the old address
// removes itself, with its saved pages and its notifications, so nobody is notified twice.
const MOVED = location.hostname === "zulhacogroup.com";
if (!MOVED) importScripts("/push-handlers.js");
const V = "zga-v3";
const SHELL = `${V}-shell`, PAGES = `${V}-pages`;
const OFFLINE = "/admin-offline.html";
const NET_TIMEOUT = 6000;

self.addEventListener("install", (e) => {
  if (MOVED) return self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then((c) => Promise.all([
    c.addAll(["/fonts/Inter-Variable.woff2", "/icons/icon-192.png"]),
    // Cloudflare sends this address on to /admin-offline, and a browser refuses a redirected answer for a page ("This
    // site can't be reached"), so only the page itself is kept.
    fetch(OFFLINE).then(async (r) => {
      if (!r.ok) throw new Error("offline page");
      await c.put(OFFLINE, new Response(await r.blob(), { headers: { "content-type": "text/html; charset=utf-8" } }));
    }),
  ])).then(() => self.skipWaiting()));
});
async function retire() {
  const sub = await self.registration.pushManager?.getSubscription().catch(() => null);
  await sub?.unsubscribe().catch(() => {});
  await Promise.all((await caches.keys()).filter((k) => k.startsWith("zga-")).map((k) => caches.delete(k)));
  await self.registration.unregister();
}
self.addEventListener("activate", (e) => {
  if (MOVED) return e.waitUntil(retire());
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("zga-") && !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => {
  if (e.data?.type === "clear") e.waitUntil(caches.delete(PAGES));
});

const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
const saveable = (res) => res && res.ok && res.type === "basic" && !res.redirected && !(res.headers.get("cache-control") || "").includes("no-store-offline");

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(PAGES);
  const live = fetch(req).then((res) => {
    if (saveable(res)) cache.put(req, res.clone());
    return res;
  });
  try {
    return await timeout(live, NET_TIMEOUT);
  } catch {
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    // Slow is not offline: with nothing saved to show, keep waiting for the answer.
    try {
      return await live;
    } catch {}
    if (fallbackUrl) return (await caches.match(fallbackUrl)) || Response.error();
    return Response.error();
  }
}

// On admin.zulhacogroup.com the worker has the whole address and its pages have no /admin in front.
const WHOLE = new URL(self.registration.scope).pathname === "/";
const isPage = (p) => p.startsWith("/admin") || (WHOLE && !/^\/(api|_next|images)\//.test(p) && !/^\/[^/]*\.[^/]*$/.test(p));

self.addEventListener("fetch", (e) => {
  if (MOVED) return;
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // Never store sign-in, session, payment or webhook traffic.
  if (/^\/(api\/(session|paystack|cron)|(admin\/)?(login|2fa))(\/|$)/.test(url.pathname)) return;
  // App shell: same URL, same file. Cache first.
  if (/^\/(_next\/static|fonts|icons|brand)\//.test(url.pathname)) {
    e.respondWith(caches.open(SHELL).then(async (c) => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }));
    return;
  }
  // Admin pages (full loads and in-app navigations): fresh when possible, last saved copy when not.
  if (isPage(url.pathname)) {
    e.respondWith(networkFirst(req, req.mode === "navigate" ? OFFLINE : null));
    return;
  }
  // Read-only admin data (notification count, search): try the network, then the last answer.
  if (/^\/api\/admin\/(inbox|search)/.test(url.pathname)) e.respondWith(networkFirst(req, null));
});
