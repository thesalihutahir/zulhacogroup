import { divisionUrl } from "@/lib/core/division-address.js";
import DonateForm from "@/components/DonateForm";
import { getSettings } from "@/lib/settings";
import site from "@/lib/site.json";
import Link from "next/link";
import { Button, Icon } from "@/components/ui/core";
import { groupMeta } from "@/lib/seo";

// Cached for a minute; staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/donate", {
  title: "Donate to Zulhaco Aid",
  description: "Support educational, community and humanitarian initiatives through Zulhaco Aid in Kaduna, Nigeria.",
  card: "aid",
});
export default async function Donate() {
  const s = await getSettings();
  return (
    <div data-world="aid" className="wrap max-w-xl pb-16 pt-10 sm:pb-24 sm:pt-14">
      <Link
        href={divisionUrl("aid")}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-link no-underline hover:underline"
      >
        <Icon name="left" size={14} />
        Zulhaco Aid
      </Link>
      <h1 className="mt-4 !text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]">
        Support our work.
      </h1>
      <p className="mb-8 mt-3 text-[17px] leading-relaxed text-muted">
        Donations support Zulhaco Aid’s educational, community and humanitarian initiatives.
      </p>
      {s.donationsEnabled ? (
        <DonateForm />
      ) : (
        <div className="border-y border-line py-6">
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
