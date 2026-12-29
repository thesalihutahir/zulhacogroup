import { getDivision, getPortfolio } from "@/lib/content";
import PortfolioGrid from "@/components/site/PortfolioGrid";
import { Block, SectionHeading } from "@/components/site/parts";
import { divisionMeta } from "@/lib/seo";

export const revalidate = 60;
export async function generateMetadata({ params }) {
  const d = getDivision((await params).slug);
  return d
    ? divisionMeta(d, "/portfolio", {
        title: `Our Work | ${d.name}`,
        description: `Selected work from ${d.name} in Kaduna, Nigeria.`,
        index: (await getPortfolio(d.slug)).length > 0,
      })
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
