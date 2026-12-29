import ContactView from "@/components/site/ContactView";
import { getDivision } from "@/lib/content";
import { divisionMeta } from "@/lib/seo";

export const revalidate = 60;
export async function generateMetadata({ params }) {
  const d = getDivision((await params).slug);
  return d
    ? divisionMeta(d, "/contact", {
        title: `Contact ${d.name} in Kaduna, Nigeria`,
        description: `Call, WhatsApp, email or visit ${d.name} in Kaduna North, Nigeria. See our working hours and send us a message.`,
      })
    : {};
}
export default async function DivisionContact({ params }) {
  return <ContactView division={getDivision((await params).slug)} />;
}
