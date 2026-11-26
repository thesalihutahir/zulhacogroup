import TrackLookup from "@/components/TrackLookup";
import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "Track your request", robots: { index: false } };
export default function Track() {
  return (<Section><Kicker>Track</Kicker><h1 className="mb-3">Track your request.</h1><p className="mb-6 max-w-xl text-slate">Use the link in your confirmation email, or enter your details to have it sent again.</p><TrackLookup /></Section>);
}
