import { getPortfolio } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { WorkIndex } from "@/components/site/WorkPage";
import { groupMeta } from "@/lib/seo";

export const generateMetadata = async () =>
  groupMeta("/portfolio", {
    title: "Our Work | Zulhaco Group",
    description: "Finished work from Zulhaco Prints, Multimedia, Apparel and Aid in Kaduna, Nigeria.",
    index: (await getPortfolio()).length > 0,
  });

/** The whole group's finished work. ?division=prints is the older address of one division's part of it. */
export default async function Portfolio({ searchParams }) {
  const [q, items, settings] = await Promise.all([searchParams, getPortfolio(), getSettings()]);
  return <WorkIndex items={items} settings={settings} start={q?.show || q?.division} />;
}
