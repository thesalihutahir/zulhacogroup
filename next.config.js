/** @type {import("next").NextConfig} */
const secure = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];
const noStore = [{ key: "Cache-Control", value: "no-store, max-age=0" }];
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { remotePatterns: [{ protocol: "https", hostname: "firebasestorage.googleapis.com" }] },
  async headers() {
    return [
      { source: "/:path*", headers: secure },
      // service workers must be re-checked on every visit so fixes reach installed apps quickly
      ...["/admin-sw.js", "/sw.js"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: "no-cache" }] })),
      // pages and APIs that show personal or financial information must never be stored by browsers or proxies
      ...["/admin/:path*", "/api/:path*", "/account/:path*", "/track/:path*", "/invoice/:path*", "/quote/:path*", "/unsubscribe"].map((source) => ({ source, headers: noStore })),
    ];
  },
};
module.exports = nextConfig;
