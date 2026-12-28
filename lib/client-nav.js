// The customer's side menu (approved 27 Dec 2026). The same frame as the admin's.
export const CLIENT_NAV = [
  { id: "home", label: "Home", icon: "home", href: "/account" },
  { id: "jobs", label: "My jobs", icon: "box", href: "/account/jobs" },
  { id: "new", label: "New request", icon: "plus", href: "/request-quote" },
  { id: "payments", label: "Payments", icon: "wallet", href: "/account/payments" },
  { id: "details", label: "My details", icon: "user", href: "/account/profile" },
];

/** Which menu item a page belongs to. */
export function clientSection(path) {
  if (path.startsWith("/account/jobs") || path.startsWith("/quote")) return "jobs";
  if (path.startsWith("/account/payments") || path.startsWith("/invoice")) return "payments";
  if (path.startsWith("/account/profile")) return "details";
  if (path.startsWith("/request-quote")) return "new";
  return "home";
}
