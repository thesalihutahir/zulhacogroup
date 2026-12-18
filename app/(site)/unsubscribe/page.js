import UnsubscribeButton from "@/components/site/UnsubscribeButton";
import { Block, SectionHeading } from "@/components/site/parts";

export const metadata = { title: "Unsubscribe", robots: { index: false } };
export default async function Unsubscribe({ searchParams }) {
  const q = await searchParams;
  return (
    <Block>
      <SectionHeading
        kicker="Emails"
        title="Unsubscribe from news and offers."
        lead="You will still receive quotes, replies to your messages and security emails."
      />
      <UnsubscribeButton e={String(q?.e || "")} t={String(q?.t || "")} />
    </Block>
  );
}
