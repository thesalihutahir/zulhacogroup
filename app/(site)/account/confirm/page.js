import { ConfirmEmail } from "@/components/AccountLinks";
import { insidePath } from "@/lib/inside-path";

export const metadata = { title: "Confirm your email", robots: { index: false }, referrer: "no-referrer" };
export default async function Confirm({ searchParams }) {
  const q = (await searchParams) || {};
  return (
    <div className="wrap max-w-md pb-16 pt-8">
      <ConfirmEmail
        code={typeof q.code === "string" ? q.code : ""}
        signIn={`/account/login?next=${encodeURIComponent(insidePath(q.next))}`}
      />
    </div>
  );
}
