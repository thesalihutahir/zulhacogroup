import ContactView from "@/components/site/ContactView";
import { groupMeta } from "@/lib/seo";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/contact", {
  title: "Contact Zulhaco Group in Kaduna, Nigeria",
  description:
    "Call, WhatsApp, email or visit Zulhaco Group in Kaduna North, Nigeria. See our working hours and send us a message.",
});
export default function Contact() {
  return <ContactView />;
}
