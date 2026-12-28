/** ₦2,500 or ₦2,500.50: kobo only when there are some, and then both digits. */
export const naira = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return "₦" + v.toLocaleString("en-NG", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });
};
export const fmtDate = (v) => {
  if (!v) return "";
  const d = typeof v === "number" || typeof v === "string" ? new Date(v) : v;
  return d.toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};
/** "today, 4:42 PM", "yesterday, 9:05 AM", "Fri 25 Dec, 2:05 PM", and with the year once it is another year. Lagos time. */
export const fmtWhen = (v, now = Date.now()) => {
  if (!v) return "";
  const lagos = (ms) => new Date(ms + 3600000),
    ms = new Date(v).getTime(),
    d = lagos(ms),
    n = lagos(now),
    day = (x) => Math.floor(x.getTime() / 86400000),
    ago = day(n) - day(d);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  if (ago === 0) return `today, ${time}`;
  if (ago === 1) return `yesterday, ${time}`;
  const date = d
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
      ...(d.getUTCFullYear() === n.getUTCFullYear() ? {} : { year: "numeric" }),
    })
    .replace(",", "");
  return `${date}, ${time}`;
};
export const slugify = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
export const safeName = (s) =>
  String(s || "file")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .slice(-100);
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );

/** "2026-03-05" -> "5 Mar 2026". Safe on the server and in the browser. Returns "" for an empty or malformed date. */
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtISO = (v) => {
  const [y, m, d] = String(v || "")
    .split("-")
    .map(Number);
  return y && m >= 1 && m <= 12 && d ? `${d} ${MONTHS_SHORT[m - 1]} ${y}` : "";
};

/** WhatsApp chat link for a Nigerian number (0… becomes 234…). */
export const waLink = (phone, text = "") => {
  const d = String(phone || "").replace(/\D/g, "");
  const intl = d.startsWith("0") ? "234" + d.slice(1) : d;
  return `https://wa.me/${intl}${text ? "?text=" + encodeURIComponent(text) : ""}`;
};
