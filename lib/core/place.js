// Floating panel placement (pure, testable).
/** Where to put a floating panel so it stays fully on screen. */
export function placePanel(t, size, view, { align = "start", gap = 8, margin = 8 } = {}) {
  const below = view.h - t.bottom - gap - margin,
    above = t.top - gap - margin;
  const up = size.h > below && above > below;
  let top = up ? t.top - gap - size.h : t.bottom + gap;
  top = Math.max(margin, Math.min(top, view.h - margin - size.h));
  let left = align === "end" ? t.right - size.w : t.left;
  left = Math.max(margin, Math.min(left, view.w - margin - size.w));
  return { top, left, up, maxH: Math.max(160, up ? above : below) };
}
