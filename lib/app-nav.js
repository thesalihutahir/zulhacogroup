// Bottom bar destinations for the public site and the client account (one app, three contexts).
// Each tab: [icon, label, href, main?]. The main tab is the raised centre action.

export const GROUP_TABS = [
  ["home", "Home", "/"],
  ["grid", "Divisions", "/divisions"],
  ["plus", "Request", "/request-quote", true],
  ["truck", "Track", "/track"],
  ["user", "Account", "/account"],
];

export const divisionTabs = (d) => [
  ["home", "Home", `/divisions/${d}`],
  ["list", "Services", `/divisions/${d}#services`],
  d === "aid" ? ["heart", "Donate", "/donate", true] : ["plus", "Request", `/request-quote?division=${d}`, true],
  ["truck", "Track", `/track?division=${d}`],
  ["user", "Account", "/account"],
];

export const ACCOUNT_TABS = [
  ["home", "Home", "/account"],
  ["box", "Jobs", "/account/jobs"],
  ["plus", "New", "/request-quote", true],
  ["wallet", "Payments", "/account/payments"],
  ["user", "Profile", "/account/profile"],
];

/** Secondary pages, reached from the "More" sheet (phone) or menu (desktop). */
export const MORE_LINKS = [
  ["/about", "About Zulhaco", "info"],
  ["/contact", "Contact us", "phone"],
  ["/portfolio", "Our work", "image"],
  ["/insights", "Insights", "book"],
  ["/careers", "Careers", "briefcase"],
  ["/faq", "Questions", "quote"],
];
/** Privacy, terms and cookies stay one tap away on every page (NDPA): in More and on the Contact page. */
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
