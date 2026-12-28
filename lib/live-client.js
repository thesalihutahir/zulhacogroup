// The page's side of live updates (server side: /api/live and live/). `connect` keeps one connection open, reconnects
// by itself, and where live rooms are not available asks the page to check every so often instead.
const PING = 25000, // keeps the connection from being closed as idle
  CHECK = 20000, // without a connection: how often a visible page checks
  RENEW = 6 * 3600000; // a page left open renews the sign-in this often

/**
 * body: what to follow (see /api/live). Calls back:
 *   onEvent({ t: "change", what } | { t: "messages" } | { t: "typing", … })
 *   onCheck(): something may have been missed (just reconnected, or no live connection): load again.
 *   onOpen({ uid, live }), onEnd(status): the person is not signed in (401) or may not follow this (403).
 * Returns { send(event), close() }.
 */
export function connect(body, { onEvent, onCheck, onOpen, onEnd }) {
  let ws = null,
    over = false,
    tries = 0,
    opened = 0,
    renewed = Date.now();
  const timers = {};
  const again = (ms) => {
    clearTimeout(timers.retry);
    if (!over) timers.retry = setTimeout(open, ms);
  };
  // 1 s, 2 s, 4 s … up to half a minute, spread out so all pages do not come back in the same instant.
  const backoff = () => again(Math.min(30000, 1000 * 2 ** tries++) * (0.7 + Math.random() * 0.6));

  async function open() {
    if (over || ws) return;
    let j;
    try {
      const r = await fetch("/api/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (over) return;
      if (r.status === 401 || r.status === 403) {
        over = true;
        stop();
        return onEnd?.(r.status);
      }
      j = await r.json();
      if (!r.ok) throw new Error(j.error);
    } catch {
      return backoff();
    }
    if (over) return;
    renewed = Date.now();
    onOpen?.(j);
    if (!j.live) return; // the timer below does the checking
    const s = (ws = new WebSocket(
      `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/live/socket?pass=${encodeURIComponent(j.pass)}`
    ));
    s.onopen = () => {
      tries = 0;
      if (opened++) onCheck?.(); // not the first time: catch up on what was missed
    };
    s.onmessage = (e) => {
      if (e.data === "pong") {
        s.heard = Date.now();
        return;
      }
      try {
        onEvent?.(JSON.parse(e.data));
      } catch {}
    };
    s.onclose = () => {
      if (ws === s) ws = null;
      if (!over) backoff();
    };
    s.heard = Date.now();
  }

  const live = () => ws?.readyState === 1;
  timers.ping = setInterval(() => {
    if (!live()) return;
    // A phone that slept or changed network can hold a dead connection that never says so.
    if (Date.now() - ws.heard > PING * 2.5) return drop();
    ws.send("ping");
  }, PING);
  timers.check = setInterval(() => {
    if (!live() && document.visibilityState === "visible" && navigator.onLine !== false) onCheck?.();
  }, CHECK);
  function drop() {
    const s = ws;
    ws = null;
    s?.close();
    tries = 0;
    open();
  }
  const wake = () => {
    if (over || document.visibilityState !== "visible") return;
    if (Date.now() - renewed > RENEW) return drop();
    if (live()) {
      if (Date.now() - ws.heard > PING * 2) drop();
    } else {
      onCheck?.();
      if (!ws) again(0);
    }
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);
  function stop() {
    clearTimeout(timers.retry);
    clearInterval(timers.ping);
    clearInterval(timers.check);
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("online", wake);
  }
  open();
  return {
    send(event) {
      if (live()) ws.send(JSON.stringify(event));
    },
    close() {
      over = true;
      stop();
      ws?.close();
      ws = null;
    },
  };
}
