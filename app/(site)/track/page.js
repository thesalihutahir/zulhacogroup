import TrackLookup from "@/components/TrackLookup";
import { Block, SectionHeading } from "@/components/site/parts";

export const metadata = { title: "Track your request", robots: { index: false } };
export default function Track() {
  return (
    <Block>
      <SectionHeading
        as="h1"
        kicker="Track"
        title="Where is my request?"
        lead="Use the link in your confirmation email, or enter your details to have it sent again."
      />
      <div className="reveal">
        <TrackLookup />
      </div>
    </Block>
  );
}
