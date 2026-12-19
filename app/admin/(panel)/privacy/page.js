import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import PrivacyView from "@/components/admin/PrivacyView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy and data" };
export default async function Privacy() {
  await requireStaff("customers:privacy");
  const rows = (await db().collection("privacyRequests").limit(100).get()).docs
    .map(snap)
    .sort((a, b) => b.createdMs - a.createdMs)
    .map((r) => ({ id: r.id, email: r.email, status: r.status, createdMs: r.createdMs }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Privacy and data</h1>
        <p className="text-muted">Handle customers’ requests to see or erase their personal data.</p>
      </div>
      <PrivacyView requests={rows} />
    </div>
  );
}
