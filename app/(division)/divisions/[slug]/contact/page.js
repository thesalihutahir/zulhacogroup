import ContactView from "@/components/site/ContactView";
import { getDivision } from "@/lib/content";
import { divisionUrl } from "@/lib/core/division-address.js";

export const revalidate = 60;
export async function generateMetadata({ params }) {
  const d = getDivision((await params).slug);
  return d
    ? {
        title: `Contact | ${d.name}`,
        description: `Contact ${d.name} in Kaduna, Nigeria.`,
        alternates: { canonical: divisionUrl(d.slug, "/contact") },
      }
    : {};
}
export default async function DivisionContact({ params }) {
  return <ContactView division={getDivision((await params).slug)} />;
}
