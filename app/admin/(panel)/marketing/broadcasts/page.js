import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadBroadcasts, recipients } from "@/lib/marketing";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import BroadcastManager from "@/components/admin/marketing/BroadcastManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Broadcasts" };
export default async function Broadcasts() {
  const staff = await requireStaff("marketing:broadcast");
  const tabs = await marketingGate(staff);
  const [list, audience] = await Promise.all([loadBroadcasts(), recipients()]);
  const items = list
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((b) => ({
      id: b.id,
      subject: b.subject,
      body: b.body,
      status: b.status,
      sent: b.sent || 0,
      total: b.total || 0,
      sentAt: b.sentAt || null,
    }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Broadcasts</h1>
        <p className="text-muted">News and offers, sent only to customers who agreed to receive them.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <BroadcastManager items={items} audience={audience.length} />
    </div>
  );
}
