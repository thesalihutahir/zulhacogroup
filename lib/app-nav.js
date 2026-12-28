// Links and the "current page" rule shared by the public website's header and footer.

/** Privacy, terms and cookies stay one tap away on every page (NDPA): in the footer and on the Contact page. */
export const LEGAL_LINKS = [
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
  ["/cookies", "Cookies"],
];

/** True when `href` is the current page (or a parent of it). Hash links never count as current. */
export function isActive(path, href) {
  const h = href.split("?")[0];
  if (h.includes("#")) return false;
  if (h === "/" || h === "/account" || /^\/divisions\/[^/]+$/.test(h)) return path === h;
  return path === h || path.startsWith(h + "/");
}
