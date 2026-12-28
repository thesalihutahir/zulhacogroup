import ContactView from "@/components/site/ContactView";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = { title: "Contact", description: "Contact Zulhaco Group in Kaduna, Nigeria." };
export default function Contact() {
  return <ContactView />;
}
