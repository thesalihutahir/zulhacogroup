"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Icon, Spinner } from "@/components/ui/core";
import { lockOn } from "@/lib/core/scan-frame.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** How long the tick, or "not this one", stays before the page goes on. */
const SHOW_OK = 640,
  SHOW_NO = 1100;
/** A code that was looked up can be scanned again once it has been out of view this long. */
const FORGET = 1500;

/** What to say when there is no picture. `retry`: trying again can help. */
const TROUBLE = {
  blocked: {
    text: "The camera is blocked. Allow it in the browser’s settings, or type the code.",
    retry: true,
  },
  missing: { text: "No camera was found on this device. Type the code instead." },
  failed: { text: "The camera did not start. Another app may be using it.", retry: true },
};
const troubleOf = (e) =>
  e?.name === "NotAllowedError"
    ? "blocked"
    : ["NotFoundError", "OverconstrainedError"].includes(e?.name)
      ? "missing"
      : "failed";

/**
 * Reads QR codes from the video: with the browser's own reader where it has one (Chrome on Android and Mac), otherwise
 * with jsQR, fetched only then (iPhone, Windows, Firefox). Gives { text, corners } or null.
 */
async function makeReader() {
  if ("BarcodeDetector" in window) {
    const can = await window.BarcodeDetector.getSupportedFormats().catch(() => []);
    if (can.includes("qr_code")) {
      const own = new window.BarcodeDetector({ formats: ["qr_code"] });
      return async (video) => {
        const c = (await own.detect(video).catch(() => []))[0];
        return c ? { text: c.rawValue, corners: c.cornerPoints } : null;
      };
    }
  }
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    // A smaller copy is enough to read from and keeps the page quick.
    const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * k);
    canvas.height = Math.round(video.videoHeight * k);
    if (!canvas.width || !canvas.height) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const c = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
    if (!c?.data) return null;
    const { topLeftCorner: a, topRightCorner: b, bottomRightCorner: d, bottomLeftCorner: e } = c.location;
    return { text: c.data, corners: [a, b, d, e].map((p) => ({ x: p.x / k, y: p.y / k })) };
  };
}

/**
 * The scanner. A frame looks for a code, its corners close in on the one it finds, and they turn green or red with the
 * answer. All movement is transform and opacity (globals.css "Scanner"), so it runs beside the camera without slowing it.
 * onCode(text): looks the code up; gives what to do next once the tick has shown, or nothing when it was refused.
 * Android app twin: lib/screens/scan_box.dart.
 */
export default function ScanCamera({ onCode, onType }) {
  const video = useRef(null),
    box = useRef(null),
    track = useRef(null),
    ask = useRef(onCode);
  const [on, setOn] = useState(false),
    [phase, setPhase] = useState("off"), // off | wake | look | check | ok | no
    [trouble, setTrouble] = useState(""),
    [lock, setLock] = useState(null),
    [light, setLight] = useState(null); // null: this camera has no light
  useEffect(() => {
    ask.current = onCode;
  }, [onCode]);

  // Someone who allowed the camera before does not have to open it by hand again.
  useEffect(() => {
    let gone = false;
    navigator.permissions
      ?.query({ name: "camera" })
      .then((p) => !gone && p.state === "granted" && setOn(true))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    if (!on) return;
    let stream,
      stopped = false;
    (async () => {
      setPhase("wake");
      setTrouble("");
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        const [s, read] = await Promise.all([
          navigator.mediaDevices
            .getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } })
            .then((x) => (stream = x)),
          makeReader(),
        ]);
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        track.current = s.getVideoTracks()[0];
        if (track.current.getCapabilities?.().torch) setLight(false);
        video.current.srcObject = s;
        await video.current.play();
        if (stopped) return;
        setPhase("look");
        let last = "",
          seen = 0;
        while (!stopped) {
          const code = document.hidden ? null : await read(video.current);
          if (stopped) return;
          const now = Date.now();
          if (code) seen = now;
          else if (last && now - seen > FORGET) last = "";
          // The same code stays in view for a while: it is looked up once.
          if (code?.text && code.text !== last) {
            last = code.text;
            const el = box.current;
            setLock(
              lockOn(
                code.corners,
                { w: video.current.videoWidth, h: video.current.videoHeight },
                { w: el.clientWidth, h: el.clientHeight }
              )
            );
            setPhase("check");
            navigator.vibrate?.(20);
            const next = await ask.current(code.text);
            if (stopped) return;
            setPhase(next ? "ok" : "no");
            await wait(next ? SHOW_OK : SHOW_NO);
            if (stopped) return;
            if (next) return next();
            setLock(null);
            setPhase("look");
            seen = Date.now();
          }
          await wait(180);
        }
      } catch (e) {
        if (stopped) return;
        setTrouble(troubleOf(e));
        setPhase("off");
        setOn(false);
      }
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
      track.current = null;
      setLight(null);
    };
  }, [on]);

  const toggleLight = async () => {
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: !light }] });
      setLight(!light);
    } catch {
      setLight(null);
    }
  };

  const bad = TROUBLE[trouble];
  const at = lock && {
    "--cx": `${lock.cx}px`,
    "--cy": `${lock.cy}px`,
    "--hw": `${lock.hw}px`,
    "--hh": `${lock.hh}px`,
  };
  return (
    <div ref={box} data-phase={phase} style={at || undefined} className="scan rounded-card bg-deep text-on-band">
      {on && <video ref={video} className="scan-video" muted playsInline />}
      {!bad && (
        <div aria-hidden="true">
          <span className="scan-shade" />
          <span className="scan-dim" />
          <span className="scan-window">
            <span className="scan-trail">
              <span />
            </span>
            <span className="scan-line" />
          </span>
          <span className="scan-frame">
            <i />
            <i />
            <i />
            <i />
          </span>
          {phase === "off" && <Icon name="qr" size={56} className="scan-idle" />}
          {phase === "ok" && (
            <span className="scan-tick">
              <span className="done-mark relative grid h-14 w-14 place-items-center rounded-[20px] bg-success-bg text-success-fg">
                <Icon name="check" size={28} />
              </span>
            </span>
          )}
        </div>
      )}
      {bad && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div className="max-w-xs space-y-5" role="alert">
            <Icon name="qr" size={40} className="mx-auto opacity-50" />
            <p className="text-on-band/85">{bad.text}</p>
            <div className="flex justify-center gap-3">
              {bad.retry && (
                <Button className="scan-second" onClick={() => setOn(true)}>
                  Try again
                </Button>
              )}
              <Button className="scan-main" onClick={onType}>
                Type the code
              </Button>
            </div>
          </div>
        </div>
      )}
      {phase === "off" && !bad && (
        <div className="absolute inset-x-0 bottom-0 space-y-4 p-6 text-center">
          <p className="mx-auto max-w-[17rem] text-on-band/85">
            Scan the code on the receipt or on the customer’s phone.
          </p>
          <Button className="scan-main" onClick={() => setOn(true)}>
            Open the camera
          </Button>
        </div>
      )}
      {light !== null && ["look", "check", "no"].includes(phase) && (
        <button
          type="button"
          aria-label="Light"
          title="Light"
          aria-pressed={light}
          onClick={toggleLight}
          className={`press absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full ${light ? "bg-on-band text-deep" : "bg-deep/70 text-on-band"}`}
        >
          <Icon name="flashlight" size={20} />
        </button>
      )}
      <p role="status" className="pointer-events-none absolute inset-x-0 bottom-4 text-center">
        {phase !== "off" && (
          <span key={phase} className="scan-says bg-deep/80 text-sm font-medium text-on-band">
            {phase === "check" && <Spinner size={16} />}
            {
              {
                wake: "Starting the camera",
                look: "Point at the code on the receipt",
                check: "Checking the code",
                ok: "Code matches",
                no: "That one did not work",
              }[phase]
            }
          </span>
        )}
      </p>
    </div>
  );
}
