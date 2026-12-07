import "./tokens.css";
import "./globals.css";
import ThemeScript from "@/components/theme/ThemeScript";
import Providers from "@/components/Providers";

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "Zulhaco Group", template: "%s | Zulhaco Group" },
  description: "Zulhaco Group: printing, multimedia, apparel and community impact from Kaduna, Nigeria. Ethics at Heart, Value in Hand.",
  openGraph: { siteName: "Zulhaco Group", type: "website", locale: "en_NG" },
};
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#003B50" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head><ThemeScript /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
