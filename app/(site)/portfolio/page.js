import { getPortfolio, divisions } from "@/lib/content";
import PortfolioGrid from "@/components/site/PortfolioGrid";
import { Block, SectionHeading } from "@/components/site/parts";
import { DIVISION_SLUGS } from "@/lib/world";
import { groupMeta } from "@/lib/seo";

export const generateMetadata = async () =>
  groupMeta("/portfolio", {
    title: "Our Work | Zulhaco Group",
    description: "Selected work from Zulhaco Prints, Multimedia, Apparel and Aid.",
    index: (await getPortfolio()).length > 0,
  });
export default async function Portfolio({ searchParams }) {
  const q = (await searchParams)?.division;
  const division = DIVISION_SLUGS.includes(q) ? q : "all";
  const work = await getPortfolio();
  const name = division === "all" ? null : divisions.find((d) => d.slug === division)?.name;
  return (
    <Block>
      <SectionHeading as="h1" title={name ? `${name}: our work.` : "Our work."} />
      <PortfolioGrid
        key={division}
        initial={division}
        items={work}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
      />
    </Block>
  );
}
