"use client";
import { useEffect } from "react";
import { FeedbackProvider } from "@/components/ui/feedback";
import { play, unlockSound } from "@/lib/sound";

export default function Providers({ children }) {
  useEffect(() => {
    unlockSound();
    // A push arrived while this page is open: play its Zulhaco sound here (notifications themselves cannot).
    const onMsg = (e) => {
      if (e.data?.type === "zg-sound")
        play(e.data.sound, { voice: location.pathname.startsWith("/admin") ? "admin" : "site" });
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => navigator.serviceWorker?.removeEventListener("message", onMsg);
  }, []);
  return <FeedbackProvider>{children}</FeedbackProvider>;
}
