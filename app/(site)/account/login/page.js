import { redirect } from "next/navigation";
import { AccountLogin } from "@/components/AccountAuth";
import { getSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/app";

export const metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }) {
  const q = await searchParams,
    next = typeof q?.next === "string" && q.next.startsWith("/") && !q.next.startsWith("//") ? q.next : "/account";
  const s = await getSession();
  if (s && s.staff !== true && s.email) redirect(next);
  return (
    <div className="wrap max-w-md pb-10 pt-4">
      <PageHeader
        title="Your Zulhaco account"
        sub="Request quotes, accept them, approve proofs, pay invoices and follow every order in one place."
      />
      <AccountLogin next={next} verified={q?.verified === "1"} startWith={q?.mode === "signup" ? "signup" : "signin"} />
    </div>
  );
}
