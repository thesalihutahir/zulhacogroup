// Zulhaco client account worker (scope /account/). Only for push notifications: it does not cache pages or make
// the website installable.
importScripts("/push-handlers.js");
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
