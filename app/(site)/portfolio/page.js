import { getPortfolio, divisions } from "@/lib/content";
import PortfolioGrid from "@/components/site/PortfolioGrid";
import { Block, SectionHeading } from "@/components/site/parts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portfolio", description: "Selected work from Zulhaco Group's divisions." };
export default async function Portfolio() {
  const work = await getPortfolio();
  return (<Block><SectionHeading kicker="Portfolio" title="Our work." /><PortfolioGrid items={work} divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))} /></Block>);
}
