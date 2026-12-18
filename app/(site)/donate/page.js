import DonateForm from "@/components/DonateForm";
import { getSettings } from "@/lib/settings";
import site from "@/lib/site.json";
import { Block, SectionHeading } from "@/components/site/parts";
import { Button } from "@/components/ui/core";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = {
  title: "Donate to Zulhaco Aid",
  description: "Support educational, community and humanitarian initiatives through Zulhaco Aid.",
};
export default async function Donate() {
  const s = await getSettings();
  return (
    <div data-world="aid">
      <Block>
        <SectionHeading
          as="h1"
          kicker="Zulhaco Aid"
          title="Support our work."
          lead="Donations support Zulhaco Aid’s educational, community and humanitarian initiatives."
        />
        <p className="reveal mb-8 max-w-xl text-sm text-muted">
          Zulhaco Aid is a division of {site.company.legal} ({site.company.rc}); it is not a separately registered
          non-governmental organisation. Payments are processed securely by Paystack.
        </p>
        {s.donationsEnabled ? (
          <div className="reveal">
            <DonateForm />
          </div>
        ) : (
          <div className="max-w-md rounded-[var(--r-card)] bg-card p-6 shadow-sm ring-1 ring-line">
            <p className="mb-4">Online donations are not open yet. Please get in touch to support Zulhaco Aid.</p>
            <Button href="/contact" variant="outline">
              Contact us
            </Button>
          </div>
        )}
      </Block>
    </div>
  );
}
