import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "Cookie Notice" };
export default function Page() {
  return (<Section><Kicker>Legal</Kicker><h1 className="mb-4">Cookie Notice</h1>
    <p className="mb-4 rounded-lg bg-cta/30 p-3 text-sm">Draft text. To be reviewed by legal counsel before launch.</p>
    <p className="max-w-2xl">This website uses only essential cookies, for example to keep you signed in to your account or the staff area. We do not use advertising cookies. If we add analytics, we will update this notice.</p></Section>);
}
