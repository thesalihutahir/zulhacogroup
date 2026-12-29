// ---- Money ----
// Every naira figure on the website, in emails, on documents and in what the app is sent goes through these.
// Nothing else may write "₦" next to a number (tests/money-format.test.mjs checks), so commas and kobo never go missing.
const amountOf = (n) => {
  const v = Math.round(moneyValue(n) * 100) / 100;
  return Object.is(v, -0) ? 0 : v;
};
const written = (n, least) => {
  const v = amountOf(n),
    digits = Math.abs(v).toLocaleString("en-NG", { minimumFractionDigits: least, maximumFractionDigits: 2 });
  return `${v < 0 ? "−" : ""}₦${digits}`;
};
/** ₦2,500 or ₦2,500.50: kobo only when there are some, and then both digits. Never rounded to whole naira. */
export const naira = (n) => written(n, Number.isInteger(amountOf(n)) ? 0 : 2);
/** ₦2,500.00: always with kobo, for columns of figures that must line up. */
export const naira2 = (n) => written(n, 2);
/** naira() for an amount kept in kobo. */
export const koboText = (k) => naira((Number(k) || 0) / 100);
/** A quantity with its commas: 1,250. */
export const grouped = (n) => (Number(n) || 0).toLocaleString("en-NG");

/** What a person typed in a money box, as plain text to keep and send: "₦23,004,756.75" to "23004756.75". No more than
 *  two kobo digits. A number (a saved amount) comes back with both kobo digits when it has any. */
export function plainMoney(v) {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(2);
  const [a, ...rest] = String(v)
    .replace(/[^\d.]/g, "")
    .split(".");
  if (!a && !rest.length) return "";
  const whole = a || "0"; // zeros in front stay while typing: "1,000" without its 1 is "000", ready for a 2
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
}
/** The same text as the box shows it, with commas: "23004756.7" to "23,004,756.7". */
export const typedMoney = (v) => {
  const [a, b] = plainMoney(v).split(".");
  return a.replace(/\B(?=(\d{3})+$)/g, ",") + (b === undefined ? "" : `.${b}`);
};
/** Typed text, or a number, as a number: "₦1,250.50" to 1250.5. Empty or not a number: 0. */
export function moneyValue(v) {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[₦,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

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
