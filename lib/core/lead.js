// "Call me back" requests from visitors who aren't ready to fill in a full quote form.
// Pure checks, so they can be tested without a database.

export const LEAD_DIVISIONS = ["prints", "multimedia", "apparel", "aid", "group"];
export const LEAD_CONTACT = ["call", "whatsapp"];
/** Unhandled callback requests are deleted after this long (they hold a phone number). */
export const LEAD_KEEP_DAYS = 30;

/** Nigerian numbers in the usual shapes (0803…, +234803…, 234803…), or any 7–15 digit international number. */
export function normalisePhone(raw) {
  const s = String(raw || "").trim();
  const digits = s.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  if (/^0\d{10}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^234\d{10}$/.test(digits)) return `+${digits}`;
  return s.startsWith("+") || digits.length > 11 ? `+${digits}` : digits;
}

/** Returns { ok, value } or { ok: false, error } with a message for the visitor. */
export function validateLead(b) {
  if (!b || typeof b !== "object") return { ok: false, error: "Please fill in the form." };
  if (b.website) return { ok: false, error: "spam", spam: true }; // hidden field only bots fill in
  const name = String(b.name || "")
    .trim()
    .replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return { ok: false, error: "Please give your name." };
  const phone = normalisePhone(b.phone);
  if (!phone) return { ok: false, error: "Please give a phone number we can call." };
  const division = LEAD_DIVISIONS.includes(b.division) ? b.division : "group";
  const contactBy = LEAD_CONTACT.includes(b.contactBy) ? b.contactBy : "call";
  const need = String(b.need || "")
    .trim()
    .slice(0, 500);
  if (need.length < 3) return { ok: false, error: "Tell us briefly what you need." };
  if (b.consent !== true) return { ok: false, error: "Please agree to be contacted about this request." };
  return { ok: true, value: { name, phone, division, contactBy, need } };
}
