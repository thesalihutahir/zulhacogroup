"use client";
/**
 * Zulhaco sounds. Made live in the browser with Web Audio: no sound files to download, and nobody else has them.
 * Every sound is built from one motif, the Zulhaco "hand-off": D, then the A above it, then the D an octave up
 * (a fifth and an octave, open and calm). The website plays them as a soft glass tone; the admin as a crisper,
 * shorter tone, so staff can tell work sounds from the client's.
 *   notify   new notification: A -> D'            (the motif's last two notes, a gentle "ding-dong" upward)
 *   success  saved, sent, accepted: D -> F# -> A   (a bright, short major chord, rolled)
 *   payment  money received: D' -> A' (two high bells, a little ring), then a soft D below
 *   message  new message: one soft D' pluck
 *   scan     a code was read: one very short high A blip
 *   open, close, tap   the side menu opening and closing, and choosing something: very short and quiet
 *   error    something failed: E -> B, low and muted (falls, never harsh)
 * Off by default for nobody; anyone can turn sounds off on their profile. Respects the device being on silent only
 * in the way browsers do (phones in silent mode usually mute web audio).
 */
const KEY = "zg-sound";
const N = { B4: 493.88, D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880, D6: 1174.66, A6: 1760 };

// [frequency, start (s), length (s), level]
const SOUNDS = {
  notify: [
    [N.A5, 0, 0.5, 0.5],
    [N.D6, 0.12, 0.7, 0.45],
  ],
  success: [
    [N.D5, 0, 0.45, 0.4],
    [N.Fs5, 0.06, 0.45, 0.35],
    [N.A5, 0.12, 0.6, 0.35],
  ],
  payment: [
    [N.D6, 0, 0.35, 0.4],
    [N.A6, 0.08, 0.6, 0.3],
    [N.D5, 0.2, 0.7, 0.3],
  ],
  message: [[N.D6, 0, 0.35, 0.4]],
  scan: [[N.A6, 0, 0.09, 0.3]],
  open: [
    [440, 0, 0.12, 0.22],
    [N.D5, 0.05, 0.16, 0.2],
  ],
  close: [
    [N.D5, 0, 0.12, 0.2],
    [440, 0.05, 0.16, 0.2],
  ],
  tap: [[N.E5, 0, 0.06, 0.16]],
  error: [
    [N.E5, 0, 0.25, 0.35],
    [N.B4, 0.13, 0.4, 0.35],
  ],
};
/** The sounds a person can try in the settings (the menu's own sounds are heard by using it). */
export const SOUND_NAMES = Object.keys(SOUNDS).filter((n) => !["open", "close", "tap"].includes(n));

let ctx = null;
const audio = () => {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  return ctx;
};
export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
export const setSoundOn = (on) => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
};

/** Browsers only allow sound after the person has touched the page once; this wakes the audio on that first touch. */
export function unlockSound() {
  if (typeof window === "undefined") return;
  const wake = () => {
    const c = audio();
    if (c?.state === "suspended") c.resume().catch(() => {});
    window.removeEventListener("pointerdown", wake);
    window.removeEventListener("keydown", wake);
  };
  window.addEventListener("pointerdown", wake, { once: true });
  window.addEventListener("keydown", wake, { once: true });
}

/** Play one of the sounds. voice: "site" (soft glass) or "admin" (crisper, shorter). Quiet, never throws. */
export function play(name, { voice = "site", force = false } = {}) {
  const notes = SOUNDS[name];
  if (!notes || (!force && !soundOn())) return;
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  try {
    const admin = voice === "admin",
      t0 = c.currentTime + 0.02,
      master = c.createGain(),
      tone = c.createBiquadFilter();
    master.gain.value = admin ? 0.16 : 0.12;
    tone.type = "lowpass";
    tone.frequency.value = name === "error" ? 1400 : admin ? 6000 : 3800;
    tone.connect(master).connect(c.destination);
    for (const [f, at, len0, level] of notes) {
      const len = admin ? len0 * 0.75 : len0;
      // A bell-like note: the main tone plus a quiet higher partial, quick attack and a smooth fade.
      for (const [mult, part, type] of [
        [1, 1, admin ? "triangle" : "sine"],
        [admin ? 3 : 2.01, admin ? 0.12 : 0.18, "sine"],
      ]) {
        const o = c.createOscillator(),
          g = c.createGain(),
          s = t0 + at;
        o.type = type;
        o.frequency.value = f * mult;
        g.gain.setValueAtTime(0.0001, s);
        g.gain.exponentialRampToValueAtTime(level * part, s + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, s + len);
        o.connect(g).connect(tone);
        o.start(s);
        o.stop(s + len + 0.05);
      }
    }
  } catch {}
}
