"use client";
import Link from "next/link";
import { useMe } from "@/components/shell/useMe";

const pill = "press inline-flex min-h-[50px] items-center rounded-full px-6 font-semibold no-underline";

/** On a dark band of the main address: the way into the account, which changes once the customer is signed in. */
export default function AccountLinks() {
  const me = useMe("/");
  return (
    <div className="mt-9 flex flex-wrap gap-3">
      <Link href={me ? "/account" : "/account/login"} className={`${pill} bg-on-band text-band`}>
        {me ? "Open my account" : "Sign in"}
      </Link>
      {!me && (
        <Link
          href="/account/login?mode=signup"
          className={`${pill} border-2 border-on-band/40 text-on-band hover:border-on-band/80`}
        >
          Create an account
        </Link>
      )}
    </div>
  );
}
