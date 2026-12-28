// Each division has its own web address, prints.zulhacogroup.com and so on, and the staff admin is at
// admin.zulhacogroup.com (founders, 28 Dec 2026). Pure, so the
// pages, the address rules in next.config.js and the tests agree.
//
// A division's address holds its public pages and its own request form (/request-quote). The customer's account, quotes,
// invoices, paying, donating, and the codes printed on papers stay on the main address, so there is one account for
// every division. The same page asked for on a division's address is sent to the main one. The sign-in is shared by all
// of them (lib/session.js), so a request sent from any division lands in the same account and the same admin.
//
// The admin's pages keep their /admin/... paths on the admin address. /admin/... on the main address leads there, so
// printed job labels, old emails and older versions of the Android app keep working. /api is answered on every address:
// the app, Paystack and the regular jobs call it on the main one.
import { DIVISION_SLUGS } from "../world.js";

const SITE = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
/** Hosts that cannot have an address in front of them (free hosting names, bare numbers). */
const NO_ADDRESSES = /(^|\.)(vercel\.app|workers\.dev)$|^[\d.]+$/;
export const hasDivisionAddresses = (site = SITE()) => !NO_ADDRESSES.test(new URL(site).hostname);

/** A page on the main address, from anywhere. */
export const mainUrl = (path = "/", site = SITE()) => (hasDivisionAddresses(site) ? new URL(path, site).href : path);

/** A page of a division: divisionUrl("prints", "/portfolio"). Without own addresses it is a page under /divisions. */
export function divisionUrl(slug, path = "/", site = SITE()) {
  if (!hasDivisionAddresses(site)) return `/divisions/${slug}${path.replace(/^\/(?=$|#|\?)/, "")}`;
  const u = new URL(path, site);
  u.hostname = `${slug}.${u.hostname}`;
  return u.href;
}

/** A page of the staff admin, for links from anywhere outside it (emails, the public pages). Inside it, use the path. */
export function adminUrl(path = "/admin", site = SITE()) {
  if (!hasDivisionAddresses(site)) return path;
  const u = new URL(path, site);
  u.hostname = `admin.${u.hostname}`;
  return u.href;
}

/** The division a host name belongs to, or null for the main address and anything else. */
export function divisionOfHost(host = "", site = SITE()) {
  const base = new URL(site).hostname,
    h = String(host).split(":")[0].toLowerCase();
  return (hasDivisionAddresses(site) && DIVISION_SLUGS.find((d) => h === `${d}.${base}`)) || null;
}
/** True for the main address, the admin's and every division's. */
export function isOurHost(host = "", site = SITE()) {
  const h = String(host).split(":")[0].toLowerCase(),
    base = new URL(site).hostname;
  return h === base || (hasDivisionAddresses(site) && h === `admin.${base}`) || !!divisionOfHost(h, site);
}

/** A division page's own path, whichever way it was reached: /divisions/prints/portfolio and /portfolio are the same. */
export const pathInDivision = (slug, path = "/") => {
  const start = `/divisions/${slug}`;
  return path === start || path.startsWith(`${start}/`) ? path.slice(start.length) || "/" : path;
};

/** A division's request form. `query`: what to fill in, such as "?service=flyers". The address names the division, so
 *  the query only does where divisions have no address of their own. */
export function quoteUrl(slug, query = "", site = SITE()) {
  const q = new URLSearchParams(query);
  q.delete("division");
  const own = hasDivisionAddresses(site),
    s = new URLSearchParams([...(own ? [] : [["division", slug]]), ...q]).toString(),
    path = `/request-quote${s ? `?${s}` : ""}`;
  return own ? divisionUrl(slug, path, site) : path;
}
/** Where a "Request a quote" button for a division leads (`ask` comes from requestLink). */
export const askUrl = (slug, ask) =>
  ask.open ? quoteUrl(slug, ask.href.split("?")[1]) : divisionUrl(slug, "/contact");

/* ---- The rules for next.config.js ---- */
const hostRule = (h) => [{ type: "host", value: h.replace(/\./g, "\\.") }];
/** The pages a division's address shows. Each one lives at /divisions/<division><path> in the code. */
const PAGES = ["/", "/services/:service", "/portfolio", "/contact"];
/** Everything else goes to the main address, except the request form (one page for all, which reads the address), the
 *  website's own files and the calls its forms make. */
const ELSEWHERE = "/:path((?!api/|_next/|services/[^/]+$|portfolio$|contact$|request-quote$|.*\\.[^/]+$).+)";

/** On the admin address everything but the admin itself goes to the main address. */
const NOT_ADMIN = "/:path((?!api/|_next/|admin$|admin/|.*\\.[^/]+$).+)";

export function divisionRewrites(site = SITE()) {
  if (!hasDivisionAddresses(site)) return [];
  const base = new URL(site).hostname;
  return DIVISION_SLUGS.flatMap((d) =>
    PAGES.map((p) => ({
      source: p,
      has: hostRule(`${d}.${base}`),
      destination: `/divisions/${d}${p === "/" ? "" : p}`,
    }))
  );
}
/** Redirects for the divisions' addresses and the admin's. */
export function addressRedirects(site = SITE()) {
  if (!hasDivisionAddresses(site)) return [];
  const u = new URL(site),
    at = (host) => `${u.protocol}//${host}${u.port ? `:${u.port}` : ""}`;
  const admin = `admin.${u.hostname}`;
  const staff = [
    { source: "/admin/:path*", has: hostRule(u.hostname), destination: `${at(admin)}/admin/:path*`, permanent: false },
    { source: "/", has: hostRule(admin), destination: `${at(admin)}/admin`, permanent: false },
    { source: NOT_ADMIN, has: hostRule(admin), destination: `${at(u.hostname)}/:path`, permanent: false },
  ];
  const divisions = DIVISION_SLUGS.flatMap((d) => [
    // the old addresses of the division's pages
    {
      source: `/divisions/${d}/:path*`,
      has: hostRule(u.hostname),
      destination: `${at(`${d}.${u.hostname}`)}/:path*`,
      permanent: true,
    },
    // account, paying, printed codes, the admin and the group's own pages
    {
      source: ELSEWHERE,
      has: hostRule(`${d}.${u.hostname}`),
      destination: `${at(u.hostname)}/:path`,
      permanent: false,
    },
  ]);
  return [...staff, ...divisions];
}
