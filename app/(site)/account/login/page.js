import { redirect } from "next/navigation";
import { AccountLogin } from "@/components/AccountAuth";
import { getSession } from "@/lib/session";
import { Block } from "@/components/site/parts";

export const metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }) {
  const q = await searchParams,
    next = typeof q?.next === "string" && q.next.startsWith("/") && !q.next.startsWith("//") ? q.next : "/account";
  const s = await getSession();
  if (s && s.staff !== true && s.email) redirect(next);
  return (
    <Block>
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div>
          <h1 className="mb-4 !text-[clamp(2rem,5vw,3rem)]">Your Zulhaco account.</h1>
          <p className="max-w-md text-lg text-muted">
            Request quotes, accept them, approve proofs, pay invoices and follow every order from one dashboard.
          </p>
        </div>
        <AccountLogin
          next={next}
          verified={q?.verified === "1"}
          startWith={q?.mode === "signup" ? "signup" : "signin"}
        />
      </div>
    </Block>
  );
}
