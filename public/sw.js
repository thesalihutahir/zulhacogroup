// Zulhaco Group service worker: lets the site install as an app and show a friendly page offline.
// It never stores anything personal: admin, account, tracking, invoices and API calls always go to the network.
const VERSION = "zg-v1";
const STATIC = `${VERSION}-static`, PAGES = `${VERSION}-pages`;
const PRIVATE = /^\/(admin|api|account|track|invoice|quote|donate\/thanks|unsubscribe)(\/|$)/;

self.addEventListener("install", (e) => { e.waitUntil(caches.open(PAGES).then((c) => c.addAll(["/offline"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || PRIVATE.test(url.pathname)) return;
  // Files that never change for a given URL: serve from cache first.
  if (/^\/(_next\/static|images|fonts|icons|brand)\//.test(url.pathname)) {
    e.respondWith(caches.open(STATIC).then(async (c) => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }));
    return;
  }
  // Public pages: fresh when online, a recent copy or the offline page when not.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(req, copy)); } return res; }).catch(async () => (await caches.match(req)) || (await caches.match("/offline"))));
  }
});
