import { Header, Footer } from "@/components/SiteChrome";

export default function SiteLayout({ children }) {
  return (<><Header /><main>{children}</main><Footer /></>);
}
