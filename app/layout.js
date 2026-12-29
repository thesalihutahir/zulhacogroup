import "./tokens.css";
import "./globals.css";
import ThemeScript from "@/components/theme/ThemeScript";
import Providers from "@/components/Providers";
import { groupMeta } from "@/lib/seo";

const { openGraph, twitter, description } = groupMeta("/", {
  title: "Zulhaco Group",
  description:
    "Printing, multimedia, apparel and community support from Kaduna, Nigeria. Ethics at Heart, Value in Hand.",
});

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "Zulhaco Group", template: "%s | Zulhaco Group" },
  // For pages that set none of their own. No address here: only a page itself knows its own (lib/seo.js).
  description,
  openGraph: { ...openGraph, url: undefined },
  twitter,
  icons: {
    apple: "/icons/apple-touch-icon.png",
    icon: [
      { url: "/icons/tab-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
};
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#FAFAFA" };

export default function RootLayout({ children }) {
  return (
    <html lang="en-NG" data-theme="light" suppressHydrationWarning>
      <head>
        <ThemeScript />
        <link rel="preload" href="/fonts/Inter-Variable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
