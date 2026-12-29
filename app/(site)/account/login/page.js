import { redirect } from "next/navigation";
import { AccountLogin } from "@/components/AccountAuth";
import { getCustomer } from "@/lib/session";
import { PageHeader } from "@/components/ui/app";
import { siteUrl } from "@/lib/api";
import PhoneQr from "@/components/site/PhoneQr";
import { cardForNext } from "@/lib/core/share.js";
import { groupMeta, privateMeta } from "@/lib/seo";

/** A job link opened signed out lands here, and so does the chat app fetching its preview: show what the link is for. */
export async function generateMetadata({ searchParams }) {
  const next = (await searchParams)?.next,
    kind = typeof next === "string" ? cardForNext(next) : null;
  return kind
    ? privateMeta(kind, "Sign in")
    : {
        ...groupMeta("/account/login", {
          title: "Your Zulhaco account",
          description: "Sign in to request quotes, approve proofs, pay invoices and follow every order.",
        }),
        title: "Sign in",
        robots: { index: false },
      };
}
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
