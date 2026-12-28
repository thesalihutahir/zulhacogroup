/**
 * Where the scanner's four corners go when they close in on a code. The camera picture fills its box and is cropped
 * (object-fit: cover), so a point of the picture is scaled and shifted to its place on the screen.
 * corners: [{ x, y }] in the picture's own pixels; picture, box: { w, h }.
 * Returns the centre as an offset from the middle of the box, and half the width and height; null without corners.
 * Android app twin: lockOn in lib/screens/scan_box.dart.
 */
export function lockOn(corners, picture, box, { pad = 12, least = 34, edge = 14 } = {}) {
  if (!corners?.length || !(picture?.w > 0 && picture?.h > 0 && box?.w > 0 && box?.h > 0)) return null;
  const scale = Math.max(box.w / picture.w, box.h / picture.h);
  const side = (key, full, size) => {
    const at = corners.map((c) => (c[key] - full / 2) * scale);
    const most = size / 2 - edge;
    const half = Math.min(most, Math.max(least, (Math.max(...at) - Math.min(...at)) / 2 + pad));
    const mid = (Math.max(...at) + Math.min(...at)) / 2;
    return [Math.max(half - most, Math.min(most - half, mid)), half];
  };
  const [cx, hw] = side("x", picture.w, box.w);
  const [cy, hh] = side("y", picture.h, box.h);
  return { cx, cy, hw, hh };
}
