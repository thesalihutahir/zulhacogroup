import { notFound } from "next/navigation";
import { getDivision, getServices, getPortfolio, getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import { getSettings } from "@/lib/settings";
import DivisionHome from "@/components/world/DivisionHome";
import PrintsHome from "@/components/world/PrintsHome";
import Facts from "@/components/site/Facts";
import { DIVISION_TEXT, divisionFacts, divisionMeta } from "@/lib/seo";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export async function generateMetadata({ params }) {
  const { slug } = await params,
    d = getDivision(slug);
  return d ? divisionMeta(d, "/", DIVISION_TEXT[slug]) : {};
}

export default async function Division({ params }) {
  const { slug } = await params;
  const d = getDivision(slug);
  if (!d) notFound();
  const [services, work, settings, kind] = await Promise.all([
    getServices(slug),
    getPortfolio(slug),
    getSettings(),
    getTestimonials(slug),
  ]);
  const HomePage = slug === "prints" ? PrintsHome : DivisionHome;
  return (
    <div data-world={slug}>
      <Facts of={divisionFacts(d, services)} />
      <HomePage d={d} services={services} work={work} settings={settings}>
        <Testimonials items={kind} />
      </HomePage>
    </div>
  );
}
