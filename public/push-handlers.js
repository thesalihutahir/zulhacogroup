// Push notifications (shared by the admin worker and the client account worker).
// Shows the message, and if a Zulhaco page is open and visible, asks it to play the matching Zulhaco sound.
self.addEventListener("push", (e) => {
  let m = {};
  try {
    m = e.data ? e.data.json() : {};
  } catch {
    m = { title: "Zulhaco", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      wins.filter((w) => w.visibilityState === "visible").forEach((w) => w.postMessage({ type: "zg-sound", sound: m.sound || "notify" }));
      await self.registration.showNotification(m.title || "Zulhaco", {
        body: m.body || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        tag: m.tag || undefined,
        renotify: !!m.tag,
        data: { href: m.href || "/" },
      });
    })()
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const href = new URL(e.notification.data?.href || "/", self.location.origin).href;
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const same = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (same) {
        await same.focus();
        return same.navigate ? same.navigate(href).catch(() => self.clients.openWindow(href)) : null;
      }
      return self.clients.openWindow(href);
    })()
  );
});
