import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";
import { Header, Footer } from "@/components/Chrome";

export const metadata: Metadata = {
  title: { default: "Zulhaco Group", template: "%s | Zulhaco Group" },
  description: "Zulhaco Group: printing, multimedia, apparel and community impact. Ethics at Heart, Value in Hand.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#003B50" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Header /><main>{children}</main><Footer /></body>
    </html>
  );
}
