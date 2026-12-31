// Each division has its own web address, prints.zulhacogroup.com and so on, and the staff admin is at
// admin.zulhacogroup.com (founders, 28 Dec 2026). Pure, so the
// pages, the address rules in next.config.js and the tests agree.
//
// A division's address holds its public pages and its own request form (/request-quote). The customer's account, quotes,
// invoices, paying, donating, and the codes printed on papers stay on the main address, so there is one account for
// every division. The same page asked for on a division's address is sent to the main one. The sign-in is shared by all
// of them (lib/session.js), so a request sent from any division lands in the same account and the same admin.
//
// The admin's pages live under /admin/... in the code, in stored links and in the Android app. On the admin address that
// part is left out: /admin/jobs is admin.zulhacogroup.com/jobs. Any /admin/... address still leads to its page, so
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

/** The admin's own sections: the folders of app/admin (a test keeps the two in step). Anything else asked for on the
 *  admin address is a page of the main one. */
export const ADMIN_SECTIONS =
  "2fa activity aid approvals content customers donations finance governance inventory jobs login mail marketing me money notifications orders pay payroll people pricing privacy requests scan security settings system users".split(
    " "
  );
/** /admin/jobs/1 as the admin address shows it: /jobs/1. Other paths stay as they are. */
export const shortAdminPath = (path) => {
  const m = /^\/admin(?=$|[/?#])(.*)$/s.exec(path);
  return m ? (m[1].startsWith("/") ? m[1] : `/${m[1]}`) : path;
};
/** The same path as the code knows it, from either form. */
export const fullAdminPath = (path) =>
  /^\/admin(?=$|[/?#])/.test(path) ? path : `/admin${path.replace(/^\/(?=$|[?#])/, "")}`;
export function isAdminHost(host = "", site = SITE()) {
  return hasDivisionAddresses(site) && String(host).split(":")[0].toLowerCase() === `admin.${new URL(site).hostname}`;
}
/** The public website's addresses (the main one and the divisions'), where nobody is ever signed in as staff. */
export const isPublicHost = (host = "", site = SITE()) => isOurHost(host, site) && !isAdminHost(host, site);
/** Is this address (a full one) a page of the admin? */
export function isAdminPage(url, site = SITE()) {
  try {
    const u = new URL(url);
    return isAdminHost(u.hostname, site) || /^\/admin(\/|$)/.test(u.pathname);
  } catch {
    return false;
  }
}

/** A page of the staff admin, for links from anywhere outside it (emails, the public pages). `path` is the code's own,
 *  /admin/jobs. Inside the admin use that path as it is: our Link and useRouter shorten it. */
export function adminUrl(path = "/admin", site = SITE()) {
  if (!hasDivisionAddresses(site)) return path;
  const u = new URL(shortAdminPath(path), site);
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
  return h === base || isAdminHost(h, site) || !!divisionOfHost(h, site);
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
const PAGES = ["/", "/services/:service", "/portfolio", "/portfolio/:work", "/contact"];
/** Everything else goes to the main address, except the request form (one page for all, which reads the address), the
 *  website's own files and the calls its forms make. */
const ELSEWHERE =
  "/:path((?!api/|_next/|services/[^/]+$|portfolio$|portfolio/[^/]+$|contact$|request-quote$|.*\\.[^/]+$).+)";

/** On the admin address everything but the admin itself goes to the main address. */
const NOT_ADMIN = `/:path((?!api/|_next/|(?:admin|${ADMIN_SECTIONS.join("|")})(?:/|$)|.*\\.[^/]+$).+)`;

/** Which page each address shows. */
export function addressRewrites(site = SITE()) {
  if (!hasDivisionAddresses(site)) return [];
  const base = new URL(site).hostname;
  const admin = hostRule(`admin.${base}`);
  const staff = [
    { source: "/", has: admin, destination: "/admin" },
    {
      source: `/:section(${ADMIN_SECTIONS.join("|")})/:path*`,
      has: admin,
      destination: "/admin/:section/:path*",
    },
  ];
  const divisions = DIVISION_SLUGS.flatMap((d) =>
    PAGES.map((p) => ({
      source: p,
      has: hostRule(`${d}.${base}`),
      destination: `/divisions/${d}${p === "/" ? "" : p}`,
    }))
  );
  return [...staff, ...divisions];
}
/** Redirects for the divisions' addresses and the admin's. */
export function addressRedirects(site = SITE()) {
  if (!hasDivisionAddresses(site)) return [];
  const u = new URL(site),
    at = (host) => `${u.protocol}//${host}${u.port ? `:${u.port}` : ""}`;
  const admin = `admin.${u.hostname}`;
  const staff = [
    ...[u.hostname, admin].flatMap((h) => [
      { source: "/admin", has: hostRule(h), destination: `${at(admin)}/`, permanent: false },
      {
        source: `/admin/:section(${ADMIN_SECTIONS.join("|")})/:path*`,
        has: hostRule(h),
        destination: `${at(admin)}/:section/:path*`,
        permanent: false,
      },
    ]),
    // A mistyped admin link keeps its /admin, so staff see the admin's own "not found" and not the customers' one.
    { source: "/admin/:path*", has: hostRule(u.hostname), destination: `${at(admin)}/admin/:path*`, permanent: false },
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
/** The admin's pages on its own address, for the headers that keep them out of browsers' and search engines' stores. */
export function adminSources(site = SITE()) {
  if (!hasDivisionAddresses(site)) return [];
  const has = hostRule(`admin.${new URL(site).hostname}`);
  return ["/", `/:section(${ADMIN_SECTIONS.join("|")})/:path*`].map((source) => ({ source, has }));
}
