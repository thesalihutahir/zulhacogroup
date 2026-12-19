// Zulhaco Admin service worker (scope /admin/). Makes the admin installable and usable through network failures:
//  - the app shell (scripts, styles, fonts, icons) is kept on the device;
//  - admin pages load fresh when online and fall back to their last saved copy when not;
//  - actions taken offline are kept by the page's outbox (IndexedDB) and sent on reconnect.
// Saved pages are this signed-in person's data: they are wiped on sign-out and never shared between accounts.
importScripts("/push-handlers.js");
const V = "zga-v2";
const SHELL = `${V}-shell`, PAGES = `${V}-pages`;
const OFFLINE = "/admin-offline.html";
const NET_TIMEOUT = 6000;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll([OFFLINE, "/fonts/Inter-Variable.woff2", "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("zga-") && !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => {
  if (e.data?.type === "clear") e.waitUntil(caches.delete(PAGES));
});

const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
const saveable = (res) => res && res.ok && res.type === "basic" && !res.redirected && !(res.headers.get("cache-control") || "").includes("no-store-offline");

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(PAGES);
  try {
    const res = await timeout(fetch(req), NET_TIMEOUT);
    if (saveable(res)) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    if (fallbackUrl) return (await caches.match(fallbackUrl)) || Response.error();
    return Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // Never store sign-in, session, payment or webhook traffic.
  if (/^\/(api\/(session|paystack|cron)|admin\/(login|2fa))(\/|$)/.test(url.pathname)) return;
  // App shell: same URL, same file. Cache first.
  if (/^\/(_next\/static|fonts|icons|brand)\//.test(url.pathname)) {
    e.respondWith(caches.open(SHELL).then(async (c) => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }));
    return;
  }
  // Admin pages (full loads and in-app navigations): fresh when possible, last saved copy when not.
  if (url.pathname.startsWith("/admin")) {
    e.respondWith(networkFirst(req, req.mode === "navigate" ? OFFLINE : null));
    return;
  }
  // Read-only admin data (notification count, search): try the network, then the last answer.
  if (/^\/api\/admin\/(inbox|search)/.test(url.pathname)) e.respondWith(networkFirst(req, null));
});
