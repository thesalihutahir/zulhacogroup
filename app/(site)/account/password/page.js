import { SetPassword } from "@/components/AccountLinks";
import { insidePath } from "@/lib/inside-path";

export const metadata = { title: "Your password", robots: { index: false }, referrer: "no-referrer" };
export default async function Password({ searchParams }) {
  const q = (await searchParams) || {},
    next = encodeURIComponent(insidePath(q.next));
  return (
    <div className="wrap max-w-md pb-16 pt-8">
      <SetPassword
        code={typeof q.code === "string" ? q.code : ""}
        first={q.first === "1"}
        signIn={`/account/login?next=${next}`}
        again={`/account/login?mode=reset&next=${next}`}
      />
    </div>
  );
}
