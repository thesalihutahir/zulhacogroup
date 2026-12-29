"use client";
import { adminScope, startAdminWorker } from "@/lib/admin-worker";
import { useEffect, useState } from "react";
import { post } from "@/lib/api-client";
import { Switch } from "@/components/ui/forms";
import { play, soundOn, setSoundOn, SOUND_NAMES } from "@/lib/sound";

const LABEL = {
  notify: "New notification",
  success: "Done",
  payment: "Payment received",
  message: "New message",
  scan: "Code scanned",
  error: "Something went wrong",
};
const key = (b64) => {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Sounds and push notifications for this device. admin: the staff app (its worker is /admin-sw.js).
 *  pushOnly: just the notifications switch. */
export default function AlertSettings({ admin = false, pushOnly = false }) {
  const voice = admin ? "admin" : "site";
  const [sound, setSound] = useState(true);
  const [push, setPush] = useState({ state: "loading" }); // loading | unsupported | off | on | blocked | unavailable
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  useEffect(() => {
    setSound(soundOn());
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
        return setPush({ state: "unsupported" });
      const cfg = await fetch("/api/push")
        .then((r) => r.json())
        .catch(() => ({}));
      if (!cfg.on) return setPush({ state: "unavailable" });
      if (Notification.permission === "denied") return setPush({ state: "blocked", cfg });
      const reg = await navigator.serviceWorker.getRegistration(admin ? adminScope() : "/account/");
      const sub = await reg?.pushManager.getSubscription();
      setPush({ state: sub ? "on" : "off", cfg });
    })();
  }, [admin]);

  const toggleSound = (on) => {
    setSoundOn(on);
    setSound(on);
    if (on) play("success", { voice, force: true });
  };
  const togglePush = async (on) => {
    setBusy(true);
    setError("");
    try {
      const reg = await (admin
        ? startAdminWorker()
        : navigator.serviceWorker.register("/account-sw.js", { scope: "/account/" }));
      await navigator.serviceWorker.ready;
      if (on) {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setPush((p) => ({ ...p, state: perm === "denied" ? "blocked" : "off" }));
          return;
        }
        const sub =
          (await reg.pushManager.getSubscription()) ||
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(push.cfg.publicKey) }));
        await post("/api/push", { action: "on", subscription: sub.toJSON() });
        setPush((p) => ({ ...p, state: "on" }));
        play("notify", { voice, force: true });
      } else {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await post("/api/push", { action: "off", endpoint: sub.endpoint }).catch(() => {});
          await sub.unsubscribe();
        }
        setPush((p) => ({ ...p, state: "off" }));
      }
    } catch (e) {
      setError(e.message || "That did not work. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const note = {
    unsupported: "This browser cannot show notifications. On iPhone, add the site to your Home Screen first.",
    unavailable: "Notifications are not switched on for this website yet.",
    blocked: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back.",
  }[push.state];

  return (
    <section className="space-y-5 rounded-card bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="!text-base !font-semibold">Notifications on this device</h2>
          <p className="mt-1 text-sm text-muted">
            {admin
              ? "New requests, approvals, payments and reminders, even when the admin is closed."
              : "Your price, proof, messages and reminders, even when the site is closed."}
          </p>
        </div>
        <Switch
          checked={push.state === "on"}
          disabled={busy || !["on", "off"].includes(push.state)}
          onChange={togglePush}
          ariaLabel="Notifications on this device"
        />
      </div>
      {(note || error) && <p className="text-sm text-muted">{error || note}</p>}
      {!pushOnly && (
        <div className="border-t border-line pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="!text-base !font-semibold">Sounds</h2>
              <p className="mt-1 text-sm text-muted">
                Short Zulhaco tones for new notifications, payments and messages.
              </p>
            </div>
            <Switch checked={sound} onChange={toggleSound} />
          </div>
          {sound && (
            <div className="mt-4 flex flex-wrap gap-2">
              {SOUND_NAMES.filter((n) => admin || n !== "scan").map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => play(n, { voice, force: true })}
                  className="rounded-full border border-line bg-panel px-3 py-1.5 text-sm hover:bg-line"
                >
                  ▶ {LABEL[n]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
