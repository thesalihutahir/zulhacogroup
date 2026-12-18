export const METRICS = [
  { key: "requests", label: "New requests", format: "number" },
  { key: "orders", label: "Orders created", format: "number" },
  { key: "revenue", label: "Revenue collected", format: "naira" },
  { key: "responseMinutes", label: "Average first response (minutes)", format: "number", lowerIsBetter: true },
  { key: "quoteAcceptRate", label: "Quotes accepted (%)", format: "number" },
];
export const fmtMetric = (m, v) =>
  v === null || v === undefined
    ? "–"
    : m.format === "naira"
      ? "₦" + Math.round(v).toLocaleString("en-NG")
      : Math.round(v).toLocaleString("en-NG");
export const lastMonths = (n = 6, now = Date.now()) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(now + 3600000);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - i);
    return d.toISOString().slice(0, 7);
  });
export const monthLabel = (m) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
