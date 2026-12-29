/** @type {import("next").NextConfig} */
const secure = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
  // The camera is for our own pages only: staff scan collection codes with it.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];
// Content Security Policy, in REPORT-ONLY mode for now: browsers log what it would block (to
// /api/csp-report, visible in the hosting logs) but block nothing. Once a few weeks of logs show no
// legitimate violations, rename the header to "Content-Security-Policy" to enforce it (README §5).
// Scripts keep 'unsafe-inline' because the theme script, JSON-LD and Next's own bootstrap are inline;
// nonces would force every page to render per request and lose caching.
const paystack = "https://*.paystack.co https://*.paystack.com";
const google = "https://*.googleapis.com https://*.firebaseapp.com https://*.google.com https://apis.google.com";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://js.paystack.co https://apis.google.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.googleusercontent.com https://*.paystack.co https://*.paystack.com",
  "font-src 'self' data:",
  `connect-src 'self' ${google} ${paystack}`,
  `frame-src 'self' blob: ${paystack} https://*.firebaseapp.com https://accounts.google.com`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "report-uri /api/csp-report",
].join("; ");
// Out of search results too, whatever the page itself says.
const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
const noStore = [{ key: "Cache-Control", value: "no-store, max-age=0" }, ...noIndex];
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Put each page's title, description and picture in its <head> for every reader. By default Next.js does so only for
  // the robots it knows and adds them later for the rest, so an app it does not know (Telegram) would show a bare link.
  htmlLimitedBots: /.*/,
  // Lint runs in CI (npm run lint) rather than blocking a deploy.
  eslint: { ignoreDuringBuilds: true },
  images: { remotePatterns: [{ protocol: "https", hostname: "firebasestorage.googleapis.com" }] },
  // The divisions' and the admin's own web addresses, such as prints. and admin.zulhacogroup.com
  // (lib/core/division-address.js).
  async redirects() {
    return (await import("./lib/core/division-address.js")).addressRedirects();
  },
  async rewrites() {
    return { beforeFiles: (await import("./lib/core/division-address.js")).addressRewrites() };
  },
  async headers() {
    const { adminSources } = await import("./lib/core/division-address.js");
    return [
      { source: "/:path*", headers: [...secure, { key: "Content-Security-Policy-Report-Only", value: csp }] },
      // service workers must be re-checked on every visit so fixes reach installed apps quickly
      ...["/admin-sw.js", "/sw.js", "/account-sw.js", "/push-handlers.js"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      })),
      // pages and APIs that show personal or financial information must never be stored by browsers or proxies
      ...[
        "/admin/:path*",
        "/api/:path*",
        "/account/:path*",
        "/track/:path*",
        "/invoice/:path*",
        "/quote/:path*",
        "/unsubscribe",
      ].map((source) => ({ source, headers: noStore })),
      // The copies on free hosting names are the same website: only zulhacogroup.com belongs in search results.
      {
        source: "/:path*",
        has: [{ type: "host", value: ".*\\.(vercel\\.app|workers\\.dev)" }],
        headers: noIndex,
      },
      ...adminSources().map((x) => ({ ...x, headers: noStore })),
    ];
  },
};
module.exports = nextConfig;
