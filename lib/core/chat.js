// The shape and wording of a job's chat, shared by the website, the admin and the app (no server imports).

/** What a file's first bytes say it is, for the pictures a browser or phone can show safely. Never SVG: it can carry
 *  scripts. */
export function pictureType(b) {
  const at = (i, ...v) => v.every((x, n) => b[i + n] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  return null;
}
export const isPictureName = (name) => /\.(png|jpe?g|webp|gif)$/i.test(String(name || ""));

/** One line that stands for a message in lists, emails and notifications: its words, or what was sent. */
export function chatPreview(m) {
  if (m?.body) return m.body;
  const files = m?.files || [],
    pics = files.filter((f) => f.picture).length;
  if (!files.length) return "";
  if (files.length === 1) return pics ? "Sent a picture" : `Sent a file: ${files[0].name}`;
  return `Sent ${files.length} ${pics === files.length ? "pictures" : "files"}`;
}

/** A message as every chat screen draws it. `states`: file id → status, from the files list. */
export const chatMessage = (m, states = {}) => ({
  id: m.id,
  at: m.at,
  side: m.from === "customer" ? "customer" : "staff",
  by: m.authorName || "",
  uid: m.uid || null,
  text: m.body || "",
  internal: m.visibility === "internal",
  files: (m.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    size: f.size || 0,
    picture: !!f.picture,
    small: !!f.small,
    w: f.w || null,
    h: f.h || null,
    status: states[f.id] || "gone",
  })),
});
