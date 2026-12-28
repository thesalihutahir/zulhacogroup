// Words shared by the front desk screens on the website, the app and the server. Pure.

/** How money came in: [how the customer paid, where it landed]. */
export const METHOD_LABEL = {
  cash: ["Cash", "Cash box"],
  transfer: ["Bank transfer", "Moniepoint"],
  jaiz: ["Bank transfer", "Jaiz"],
  pos: ["POS card", "Moniepoint"],
};
/** Why a job was handed over without its code. */
export const NO_CODE_REASONS = [
  "Lost the receipt",
  "Phone is off or lost",
  "Someone else is collecting",
  "Other reason",
];

/** "K7M4PX2R" → "K7M4 PX2R": easier to read out and to type. */
export const codeText = (sig) => `${sig.slice(0, 4)} ${sig.slice(4)}`;

/** A code read by the camera or typed in → what to look up, or null. Typed codes may come with or without the job number. */
export function readCode(text) {
  const t = String(text || "").trim();
  const m = t.match(/\/v\/([orcptg])\/([^/?#]+)\/([A-Za-z0-9]{8})(?:[/?#]|$)/);
  if (m) return { kind: m[1], key: decodeURIComponent(m[2]), sig: m[3].toUpperCase() };
  const long = t.toUpperCase().match(/^(ZG-[A-Z]{2}-\d{4}-\d+)[\s·.,:-]+([A-Z0-9]{4})\s*([A-Z0-9]{4})$/);
  if (long) return { kind: "o", key: long[1], sig: long[2] + long[3] };
  const short = t.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-Z2-9]{8}$/.test(short) ? { kind: "", key: "", sig: short } : null;
}

const naira = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });
/** The receipt as a WhatsApp message. */
export const receiptMessage = (r) =>
  [
    `Hello ${r.name.split(" ")[0]}, we received ${naira(r.amount)}${r.what ? ` for ${r.what}` : ""} (${r.ref}).`,
    r.owed > 0 ? `Still to pay: ${naira(r.owed)}.` : "Nothing left to pay.",
    r.code ? `Your collection code: ${r.code}. Bring it when you collect.` : "",
    r.link ? `Receipt: ${r.link}` : "",
    "Thank you, Zulhaco.",
  ]
    .filter(Boolean)
    .join("\n");
