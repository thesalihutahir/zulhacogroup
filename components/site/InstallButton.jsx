"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/core";

/** Shows "Install app" only when the browser says the site can be installed. */
export default function InstallButton({ className = "" }) {
  const [ev, setEv] = useState(null), [done, setDone] = useState(false);
  useEffect(() => {
    const on = (e) => { e.preventDefault(); setEv(e); }, ok = () => { setDone(true); setEv(null); };
    window.addEventListener("beforeinstallprompt", on); window.addEventListener("appinstalled", ok);
    return () => { window.removeEventListener("beforeinstallprompt", on); window.removeEventListener("appinstalled", ok); };
  }, []);
  if (!ev || done) return null;
  return <button type="button" onClick={async () => { ev.prompt(); await ev.userChoice.catch(() => {}); setEv(null); }} className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line px-4 text-sm transition hover:bg-panel ${className}`}><Icon name="download" size={16} />Install app</button>;
}
