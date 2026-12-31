import { notFound, permanentRedirect } from "next/navigation";
import { getPortfolio, getWork } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { WorkProject } from "@/components/site/WorkPage";
import Facts from "@/components/site/Facts";
import { workFacts, workMeta } from "@/lib/seo";
import { workUrl } from "@/lib/core/work.js";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const generateStaticParams = async () => [];
export async function generateMetadata({ params }) {
  const w = await getWork((await params).work);
  return w ? workMeta(w) : {};
}

/** A piece of a division's finished work, with all its pictures. */
export default async function DivisionWorkPage({ params }) {
  const { slug: division, work } = await params,
    w = await getWork(work);
  if (!w) notFound();
  if (w.division !== division || w.slug !== work) permanentRedirect(workUrl(w));
  const [all, settings] = await Promise.all([getPortfolio(division), getSettings()]);
  return (
    <>
      <Facts of={workFacts(w)} />
      <WorkProject w={w} all={all} settings={settings} />
    </>
  );
}
