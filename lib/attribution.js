// First-touch attribution: remembers where a visitor came from for 30 days so a later request can be credited to its source.
import { readNote, writeNote } from "./shared-note.js";
import { divisionOfHost, isOurHost } from "./core/division-address.js";

const KEY = "zg_attr";
const HOSTS = [
  ["google", "google."],
  ["facebook", "facebook.com"],
  ["instagram", "instagram.com"],
  ["whatsapp", "whatsapp"],
  ["x", "t.co"],
  ["tiktok", "tiktok.com"],
  ["youtube", "youtube."],
  ["linkedin", "linkedin."],
];
const clean = (v, n) =>
  String(v || "")
    .toLowerCase()
    .replace(/[^a-z0-9._ -]/g, "")
    .slice(0, n);

export function captureAttribution() {
  try {
    const prev = JSON.parse(readNote(KEY) || "null");
    if (prev && Date.now() - prev.at < 30 * 86400000) return;
    const p = new URL(location.href).searchParams;
    let host = "";
    try {
      host = document.referrer ? new URL(document.referrer).hostname : "";
    } catch {}
    if (host === location.hostname || isOurHost(host)) host = "";
    const division = divisionOfHost(location.hostname);
    const known = HOSTS.find(([, h]) => host.includes(h))?.[0];
    writeNote(
      KEY,
      JSON.stringify({
        source: clean(p.get("utm_source") || known || host || "direct", 60),
        medium: clean(p.get("utm_medium") || (host ? "referral" : "none"), 40),
        campaign: clean(p.get("utm_campaign"), 60),
        code: clean(p.get("c"), 40),
        landing: `${division ? `/divisions/${division}` : ""}${location.pathname}`.slice(0, 100),
        at: Date.now(),
      }),
      30
    );
  } catch {}
}
export function getAttribution() {
  try {
    const a = JSON.parse(readNote(KEY) || "null");
    return a ? { source: a.source, medium: a.medium, campaign: a.campaign, code: a.code, landing: a.landing } : null;
  } catch {
    return null;
  }
}
