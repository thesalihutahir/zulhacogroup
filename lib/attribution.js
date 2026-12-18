// First-touch attribution: remembers where a visitor came from for 30 days so a later request can be credited to its source.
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
    const prev = JSON.parse(localStorage.getItem(KEY) || "null");
    if (prev && Date.now() - prev.at < 30 * 86400000) return;
    const p = new URL(location.href).searchParams;
    let host = "";
    try {
      host = document.referrer ? new URL(document.referrer).hostname : "";
    } catch {}
    if (host === location.hostname) host = "";
    const known = HOSTS.find(([, h]) => host.includes(h))?.[0];
    localStorage.setItem(
      KEY,
      JSON.stringify({
        source: clean(p.get("utm_source") || known || host || "direct", 60),
        medium: clean(p.get("utm_medium") || (host ? "referral" : "none"), 40),
        campaign: clean(p.get("utm_campaign"), 60),
        code: clean(p.get("c"), 40),
        landing: location.pathname.slice(0, 100),
        at: Date.now(),
      })
    );
  } catch {}
}
export function getAttribution() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || "null");
    return a ? { source: a.source, medium: a.medium, campaign: a.campaign, code: a.code, landing: a.landing } : null;
  } catch {
    return null;
  }
}
