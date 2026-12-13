export default function manifest() {
  return {
    name: "Zulhaco Group", short_name: "Zulhaco", description: "Printing, multimedia, apparel and community impact from Kaduna, Nigeria.",
    start_url: "/", scope: "/", display: "standalone", orientation: "portrait", background_color: "#FFFBFC", theme_color: "#003B50", lang: "en-NG",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Request a quote", url: "/request-quote" }, { name: "Track a request", url: "/track" }, { name: "Staff admin", url: "/admin" }],
  };
}
