import { AccountLogin } from "@/components/AccountAuth";
import { Section, Kicker } from "@/components/ui";

export const metadata = { title: "Sign in", robots: { index: false } };
export default function Login() { return (<Section><Kicker>My account</Kicker><h1 className="mb-6">Sign in.</h1><AccountLogin /></Section>); }
