import { redirect } from "next/navigation";
import { AccountLogin } from "@/components/AccountAuth";
import { getCustomer } from "@/lib/session";
import { PageHeader } from "@/components/ui/app";
import { siteUrl } from "@/lib/api";
import PhoneQr from "@/components/site/PhoneQr";

export const metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }) {
  const q = await searchParams,
    next = typeof q?.next === "string" && q.next.startsWith("/") && !q.next.startsWith("//") ? q.next : "/account";
  const s = await getCustomer();
  if (s && s.staff !== true && s.email) redirect(next);
  return (
    <div className="wrap max-w-md pb-10 pt-4">
      <PageHeader
        title="Your Zulhaco account"
        sub="Request quotes, accept them, approve proofs, pay invoices and follow every order in one place."
      />
      <AccountLogin
        next={next}
        verified={q?.verified === "1"}
        startWith={["signup", "reset"].includes(q?.mode) ? q.mode : "signin"}
      />
      <PhoneQr
        className="mt-6"
        url={`${siteUrl()}/account/login${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`}
        note="Scan to sign in on your phone. Your jobs, quotes and invoices are there too."
      />
    </div>
  );
}
