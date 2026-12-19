// Profile pictures. A person's own upload wins; otherwise the photo from their Google account; otherwise initials.
export const AVATAR_MAX_BYTES = 300 * 1024; // the browser shrinks photos to 256 x 256 first, so real ones are ~20 KB

/** The picture to show for a staff or customer record, or null. */
export const photoOf = (d) => (d && (d.photo || d.googlePhoto)) || null;

/** Recognise the image type from its first bytes (never trust the declared type). */
export function imageType(bytes) {
  const b = bytes;
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const s = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (s(0, 4) === "RIFF" && s(8, 4) === "WEBP") return "image/webp";
  return null;
}
export const avatarPath = (uid) => `avatars/${uid}`;
