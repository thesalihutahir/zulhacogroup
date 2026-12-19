import { notFound } from "next/navigation";
import { divisions, getDivision, getServices, getPortfolio, getTestimonials } from "@/lib/content";
import Testimonials from "@/components/site/Testimonials";
import { getSettings } from "@/lib/settings";
import DivisionHome from "@/components/world/DivisionHome";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export async function generateStaticParams() {
  return divisions.map((d) => ({ slug: d.slug }));
}
export async function generateMetadata({ params }) {
  const d = getDivision((await params).slug);
  return d ? { title: d.name, description: d.summary } : {};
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
  return (
    <div data-world={slug}>
      <DivisionHome d={d} services={services} work={work} settings={settings}>
        <Testimonials items={kind} />
      </DivisionHome>
    </div>
  );
}
