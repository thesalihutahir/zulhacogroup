"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/core";
import { play } from "@/lib/sound";

/** Where a scanned code may take staff: only pages on this website. */
function target(text) {
  try {
    const u = new URL(text, window.location.origin);
    if (u.origin !== window.location.origin) return null;
    if (!/^\/(v|admin|invoice|quote|account)\//.test(u.pathname)) return null;
    return u.pathname + u.search;
  } catch {
    return null;
  }
}

/** Typed codes look like "ZG-PR-2026-0004 · AB12CD34": the collection code under the client's QR. */
function typed(text) {
  const m = String(text)
    .trim()
    .toUpperCase()
    .match(/^(\S+)\s*[·.\-\s]\s*([A-Z0-9]{8})$/);
  return m ? `/v/o/${encodeURIComponent(m[1])}/${m[2]}` : null;
}

export default function Scanner() {
  const video = useRef(null);
  const router = useRouter();
  const [state, setState] = useState("idle"); // idle | on | none | denied
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && !("BarcodeDetector" in window)) setState("none");
  }, []);

  useEffect(() => {
    if (state !== "on") return;
    let stream,
      timer,
      stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const tick = async () => {
          if (stopped) return;
          const found = await detector.detect(video.current).catch(() => []);
          const url = found[0] && target(found[0].rawValue);
          if (url) {
            stopped = true;
            stream.getTracks().forEach((t) => t.stop());
            play("scan", { voice: "admin" });
            router.push(url);
            return;
          }
          if (found[0]) setError("That code is not one of ours.");
          timer = setTimeout(tick, 300);
        };
        tick();
      } catch {
        setState("denied");
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [state, router]);

  const submit = (e) => {
    e.preventDefault();
    const url = target(code) || typed(code);
    if (url) router.push(url);
    else setError("We can't read that code. Type it exactly as printed under the QR.");
  };

  return (
    <div className="space-y-4">
      {state === "on" ? (
        <div className="overflow-hidden rounded-card bg-deep">
          <video ref={video} className="aspect-square w-full object-cover" muted playsInline />
        </div>
      ) : (
        <div className="rounded-card bg-card p-5 text-center shadow-sm">
          {state === "idle" && (
            <Button icon="qr" onClick={() => setState("on")} className="w-full">
              Open the camera
            </Button>
          )}
          {state === "none" && (
            <p className="text-sm text-muted">
              This browser can't scan codes. Use your phone's camera app, or type the code below.
            </p>
          )}
          {state === "denied" && (
            <p className="text-sm text-muted">
              The camera is blocked. Allow it in the browser settings, or type the code.
            </p>
          )}
        </div>
      )}
      {error && <p className="text-sm text-danger-fg">{error}</p>}
      <form onSubmit={submit} className="space-y-2 rounded-card bg-card p-5 shadow-sm">
        <label htmlFor="code" className="text-sm font-medium">
          Or type the code
        </label>
        <input
          id="code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="ZG-PR-2026-0004 · AB12CD34"
          className="input w-full"
          autoCapitalize="characters"
        />
        <Button type="submit" variant="outline" className="w-full">
          Open
        </Button>
      </form>
    </div>
  );
}
