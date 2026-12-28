import { getDivision, getPortfolio } from "@/lib/content";
import PortfolioGrid from "@/components/site/PortfolioGrid";
import { Block, SectionHeading } from "@/components/site/parts";
import { divisionUrl } from "@/lib/core/division-address.js";

export const revalidate = 60;
export async function generateMetadata({ params }) {
  const d = getDivision((await params).slug);
  return d
    ? {
        title: `Our work | ${d.name}`,
        description: `Selected work from ${d.name}.`,
        alternates: { canonical: divisionUrl(d.slug, "/portfolio") },
      }
    : {};
}
export default async function DivisionWork({ params }) {
  const { slug } = await params,
    d = getDivision(slug);
  return (
    <Block>
      <SectionHeading as="h1" title="Our work." />
      <PortfolioGrid
        hideTabs
        initial={slug}
        items={await getPortfolio(slug)}
        divisions={[{ slug: d.slug, name: d.name }]}
      />
    </Block>
  );
}
