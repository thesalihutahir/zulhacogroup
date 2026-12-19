import DonateForm from "@/components/DonateForm";
import { getSettings } from "@/lib/settings";
import site from "@/lib/site.json";
import { PageHeader, HeroCard } from "@/components/ui/app";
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
    <div data-world="aid" className="wrap max-w-xl pb-10 pt-4">
      <PageHeader title="Donate to Zulhaco Aid" back="/divisions/aid" backLabel="Back to Zulhaco Aid" />
      <HeroCard className="mb-4">
        <p className="text-lg font-semibold">Support our work.</p>
        <p className="mt-1 text-on-band/85">
          Donations support Zulhaco Aid’s educational, community and humanitarian initiatives.
        </p>
      </HeroCard>
      {s.donationsEnabled ? (
        <DonateForm />
      ) : (
        <div className="rounded-card bg-card p-5 shadow-sm">
          <p className="mb-4">Online donations are not open yet. Please get in touch to support Zulhaco Aid.</p>
          <Button href="/contact" variant="outline">
            Contact us
          </Button>
        </div>
      )}
      <p className="mt-4 text-sm text-muted">
        Zulhaco Aid is a division of {site.company.legal} ({site.company.rc}); it is not a separately registered
        non-governmental organisation.
      </p>
    </div>
  );
}
