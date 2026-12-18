import PublicShell from "@/components/shell/PublicShell";

// Every public page is cached and rebuilt at most every 5 minutes (pages with fresher content set a shorter time),
// so header, footer and contact details follow settings changes even when nothing triggers a refresh.
export const revalidate = 300;

export default function SiteLayout({ children }) {
  return <PublicShell>{children}</PublicShell>;
}
