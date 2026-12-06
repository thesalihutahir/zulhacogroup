import { AccountLogin } from "@/components/AccountAuth";
import { Block, SectionHeading } from "@/components/site/parts";

export const metadata = { title: "Sign in", robots: { index: false } };
export default function Login() { return (<Block><SectionHeading kicker="My account" title="Sign in." lead="See all your requests and orders in one place." /><div className="reveal"><AccountLogin /></div></Block>); }
