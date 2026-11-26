import DonateForm from "@/components/DonateForm";
import { getSettings } from "@/lib/settings";
import site from "@/lib/site.json";
import { Section, Kicker } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Donate to Zulhaco Aid", description: "Support educational, community and humanitarian initiatives through Zulhaco Aid." };
export default async function Donate() {
  const s = await getSettings();
  return (
    <Section division="aid"><Kicker>Zulhaco Aid</Kicker><h1 className="mb-4">Support our work.</h1>
      <p className="mb-2 max-w-xl text-slate">Donations support Zulhaco Aid’s educational, community and humanitarian initiatives.</p>
      <p className="mb-6 max-w-xl text-sm text-slate">Zulhaco Aid is a division of {site.company.legal} ({site.company.rc}); it is not a separately registered non-governmental organisation. Payments are processed securely by Paystack.</p>
      {s.donationsEnabled ? <DonateForm /> : <p className="card max-w-md">Online donations are not open yet. Please <a className="underline" href="/contact">contact us</a> to support Zulhaco Aid.</p>}
    </Section>
  );
}
