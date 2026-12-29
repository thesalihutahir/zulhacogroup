"use client";
import { useRouter } from "@/lib/navigation";
import { Tabs } from "@/components/ui/nav";
import AssetsTab from "./AssetsTab";
import LoansTab from "./LoansTab";
import BillsTab from "./BillsTab";
import OwnersTab from "./OwnersTab";
import CashTab from "./CashTab";
import CountTab from "./CountTab";
import { MayEdit } from "./parts";

export default function RecordsView({ tab, tabs, data, divisions, today, canEdit = true }) {
  const router = useRouter();
  const props = { divisions, today };
  return (
    <MayEdit.Provider value={canEdit}>
      <div className="space-y-5">
        <Tabs tabs={tabs} value={tab} onChange={(t) => router.push(`/admin/finance/records?tab=${t}`)} />
        {tab === "assets" && <AssetsTab assets={data.assets} {...props} />}
        {tab === "loans" && <LoansTab loans={data.loans} {...props} />}
        {tab === "bills" && <BillsTab bills={data.bills} suppliers={data.suppliers} {...props} />}
        {tab === "owners" && <OwnersTab entries={data.owner} {...props} />}
        {tab === "cash" && <CashTab moves={data.moves} balances={data.balances} {...props} />}
        {tab === "count" && <CountTab stock={data.stock} counts={data.counts} {...props} />}
      </div>
    </MayEdit.Provider>
  );
}
