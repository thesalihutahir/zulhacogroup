import "./tokens.css";
import "./globals.css";
import ThemeScript from "@/components/theme/ThemeScript";
import Providers from "@/components/Providers";

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "Zulhaco Group", template: "%s | Zulhaco Group" },
  description:
    "Zulhaco Group: printing, multimedia, apparel and community impact from Kaduna, Nigeria. Ethics at Heart, Value in Hand.",
  openGraph: { siteName: "Zulhaco Group", type: "website", locale: "en_NG" },
  twitter: { card: "summary_large_image" },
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
    <html lang="en" data-theme="light" suppressHydrationWarning>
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
