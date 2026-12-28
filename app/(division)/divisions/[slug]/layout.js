import { notFound } from "next/navigation";
import PublicShell from "@/components/shell/PublicShell";
import { WorldMark } from "@/components/theme/WorldSync";
import { divisions, getDivision } from "@/lib/content";

export const revalidate = 300;
export const generateStaticParams = () => divisions.map((d) => ({ slug: d.slug }));

/** A division's own website: prints.zulhacogroup.com shows the pages in this folder (lib/core/division-address.js).
 *  In links use divisionUrl() and mainUrl(), never a bare path, because these pages sit on another address. */
export default async function DivisionLayout({ children, params }) {
  const { slug } = await params;
  if (!getDivision(slug)) notFound();
  return (
    <>
      <WorldMark world={slug} />
      <PublicShell division={slug}>{children}</PublicShell>
    </>
  );
}
