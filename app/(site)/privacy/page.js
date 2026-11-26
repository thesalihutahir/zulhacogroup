import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "Privacy Policy" };
export default function Page() {
  return (<Section><Kicker>Legal</Kicker><h1 className="mb-4">Privacy Policy</h1>
    <p className="mb-4 rounded-lg bg-cta/30 p-3 text-sm">Draft text. To be reviewed by legal counsel before launch.</p>
    <p className="max-w-2xl">We collect the details you give us (name, phone, email, organisation, request details and files) to respond to your requests, prepare quotations and deliver work. Files you upload are stored securely and scanned before our team opens them. We use trusted service providers (Google Firebase for hosting data and files, an email provider for messages and Paystack for payments). We do not sell your personal data. To ask about, correct or delete your data, contact us using the details on the Contact page. We handle personal data in line with applicable Nigerian data-protection law.</p></Section>);
}
