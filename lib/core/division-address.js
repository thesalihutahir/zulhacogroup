// Each division has its own web address: prints.zulhacogroup.com and so on (founders, 28 Dec 2026). Pure, so the
// pages, the address rules in next.config.js and the tests agree.
//
// A division's address holds its public pages only. Signing in, asking for a quote, quotes, invoices, paying, donating,
// the codes printed on papers and the admin stay on the main address, so there is one sign-in and one account for
// every division. The same page asked for on a division's address is sent to the main one.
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

/** The division a host name belongs to, or null for the main address and anything else. */
export function divisionOfHost(host = "", site = SITE()) {
  const base = new URL(site).hostname,
    h = String(host).split(":")[0].toLowerCase();
  return (hasDivisionAddresses(site) && DIVISION_SLUGS.find((d) => h === `${d}.${base}`)) || null;
}
/** True for the main address and every division's. */
export const isOurHost = (host = "", site = SITE()) =>
  String(host).split(":")[0].toLowerCase() === new URL(site).hostname || !!divisionOfHost(host, site);

/** A division page's own path, whichever way it was reached: /divisions/prints/portfolio and /portfolio are the same. */
export const pathInDivision = (slug, path = "/") => {
  const start = `/divisions/${slug}`;
  return path === start || path.startsWith(`${start}/`) ? path.slice(start.length) || "/" : path;
};

/** Where a "Request a quote" button on a division's page leads (`ask` comes from requestLink). */
export const askUrl = (slug, ask) => (ask.open ? mainUrl(ask.href) : divisionUrl(slug, "/contact"));

/* ---- The rules for next.config.js ---- */
const hostRule = (h) => [{ type: "host", value: h.replace(/\./g, "\\.") }];
/** The pages a division's address shows. Each one lives at /divisions/<division><path> in the code. */
const PAGES = ["/", "/services/:service", "/portfolio", "/contact"];
/** Everything else goes to the main address, except the website's own files and the calls its forms make. */
const ELSEWHERE = "/:path((?!api/|_next/|services/[^/]+$|portfolio$|contact$|.*\\.[^/]+$).+)";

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
export function divisionRedirects(site = SITE()) {
  if (!hasDivisionAddresses(site)) return [];
  const u = new URL(site),
    at = (host) => `${u.protocol}//${host}${u.port ? `:${u.port}` : ""}`;
  return DIVISION_SLUGS.flatMap((d) => [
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
}
