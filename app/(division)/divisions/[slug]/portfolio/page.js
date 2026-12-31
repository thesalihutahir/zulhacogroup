import { getDivision, getPortfolio, getServices } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { WorkIndex } from "@/components/site/WorkPage";
import { divisionMeta } from "@/lib/seo";

export const revalidate = 60;
export async function generateMetadata({ params }) {
  const d = getDivision((await params).slug);
  return d
    ? divisionMeta(d, "/portfolio", {
        title: `Our Work | ${d.name}`,
        description: `Finished work from ${d.name} in Kaduna, Nigeria.`,
        index: (await getPortfolio(d.slug)).length > 0,
      })
    : {};
}
export default async function DivisionWork({ params }) {
  const { slug } = await params;
  const [items, services, settings] = await Promise.all([getPortfolio(slug), getServices(slug), getSettings()]);
  return <WorkIndex division={slug} items={items} services={services} settings={settings} />;
}
