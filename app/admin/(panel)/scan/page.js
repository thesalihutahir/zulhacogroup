import { requireStaff } from "@/lib/session";
import { loadHandOver } from "@/lib/jobs-page";
import HandOver from "@/components/admin/jobs/HandOver";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hand over" };

/** Hand a finished job to its customer: scan, type the code, or check the phone number when there is none. */
export default async function HandOverPage({ searchParams }) {
  const staff = await requireStaff();
  const q = (await searchParams) || {};
  return (
    <div className="mx-auto max-w-lg">
      <HandOver
        {...await loadHandOver(staff)}
        initial={{ code: String(q.code || "").slice(0, 120), tab: q.job ? "none" : "", job: String(q.job || "") }}
      />
    </div>
  );
}
