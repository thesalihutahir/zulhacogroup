import TrackLookup from "@/components/TrackLookup";
import { PageHeader } from "@/components/ui/app";

export const metadata = { title: "Track your request", robots: { index: false } };
export default function Track() {
  return (
    <div className="wrap max-w-xl pb-10 pt-4">
      <PageHeader
        title="Track a request"
        sub="Use the link in your confirmation email, or enter your details and we’ll send it again."
      />
      <TrackLookup />
    </div>
  );
}
