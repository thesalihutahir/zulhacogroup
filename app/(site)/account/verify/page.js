import { AccountVerify } from "@/components/AccountAuth";
import { Section } from "@/components/ui";

export const metadata = { title: "Signing in", robots: { index: false } };
export default function Verify() { return (<Section><h1 className="mb-6">Signing you in</h1><AccountVerify /></Section>); }
