import { AccountVerify } from "@/components/AccountAuth";
import { Block, SectionHeading } from "@/components/site/parts";

export const metadata = { title: "Signing in", robots: { index: false } };
export default function Verify() {
  return (
    <Block>
      <SectionHeading title="Signing you in" />
      <AccountVerify />
    </Block>
  );
}
