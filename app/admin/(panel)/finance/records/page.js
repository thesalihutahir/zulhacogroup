import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { todayISO } from "@/lib/core/metrics.js";
import { bookValueKobo, monthlyDepreciationKobo, loanPosition } from "@/lib/core/records.js";
import { bankMonth } from "@/lib/records";
import RecordsView from "@/components/admin/records/RecordsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Company records" };

const TABS = [
  ["assets", "finance:assets", "Assets"],
  ["loans", "finance:loans", "Murabaha and loans"],
  ["bills", "finance:bills", "Supplier bills"],
  ["owners", "finance:owners", "Owners' money"],
  ["cash", "finance:cash", "Cash and petty cash"],
  ["bank", "finance:reconcile", "Bank reconciliation"],
  ["count", "inventory:count", "Stock count"],
];
const plain = ({ createdAt, updatedAt, ...x }) => x;
const files = async (scope) => {
  const s = await db().collection("files").where("kind", "==", "record").limit(1000).get(),
    out = {};
  s.docs
    .map(snap)
    .filter((f) => f.scope === scope)
    .forEach((f) => (out[f.requestId] ||= []).push({ id: f.id, name: f.name }));
  return out;
};

export default async function Records({ searchParams }) {
  const staff = await requireStaff();
  const tabs = TABS.filter(([, cap]) => can(staff, cap)).map(([id, , label]) => ({ id, label }));
  if (!tabs.length) redirect("/admin?denied=1");
  if (!moduleOn(await getSettings(), "finance")) redirect("/admin");
  const q = await searchParams,
    tab = tabs.some((t) => t.id === q?.tab) ? q.tab : tabs[0].id,
    today = todayISO();
  const vis = visibleDivisions(staff, TABS.find((t) => t[0] === tab)[1]),
    inV = (d) => !vis || vis.includes(d) || d === "group";
  const data = {};

  if (tab === "assets") {
    const [s, f] = await Promise.all([db().collection("assets").limit(1000).get(), files("asset")]);
    data.assets = s.docs
      .map(snap)
      .filter((a) => a.status !== "removed" && inV(a.division))
      .sort((a, b) => String(b.boughtOn).localeCompare(String(a.boughtOn)))
      .map((a) => ({
        ...plain(a),
        bookValueKobo: bookValueKobo(a),
        monthlyKobo: monthlyDepreciationKobo(a),
        files: f[a.id] || [],
      }));
  }
  if (tab === "loans") {
    const [s, f] = await Promise.all([db().collection("loans").limit(300).get(), files("loan")]);
    data.loans = s.docs
      .map(snap)
      .filter((l) => inV(l.division))
      .sort((a, b) => String(b.startedOn).localeCompare(String(a.startedOn)))
      .map((l) => ({ ...plain(l), position: loanPosition(l, today), files: f[l.id] || [] }));
  }
  if (tab === "bills") {
    const [s, su, f] = await Promise.all([
      db().collection("bills").limit(1000).get(),
      db().collection("suppliers").limit(300).get(),
      files("bill"),
    ]);
    data.bills = s.docs
      .map(snap)
      .filter((x) => inV(x.division))
      .sort((a, b) => String(b.billDate).localeCompare(String(a.billDate)))
      .map((x) => ({ ...plain(x), files: f[x.id] || [] }));
    data.suppliers = su.docs
      .map(snap)
      .filter((x) => x.active !== false)
      .map((x) => ({ id: x.id, name: x.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  if (tab === "owners") {
    const s = await db().collection("ownerMoney").limit(2000).get();
    data.owner = s.docs
      .map(snap)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdMs || 0) - (a.createdMs || 0))
      .map(plain);
  }
  if (tab === "cash") {
    const [s, ...bal] = await Promise.all([
      db().collection("cashMoves").limit(500).get(),
      ...["1000", "1010", "1050"].map((a) =>
        db().collection("ledgerBalances").where("account", "==", a).limit(2000).get()
      ),
    ]);
    const sum = (q) =>
      q.docs
        .map((d) => d.data())
        .filter((r) => inV(r.division))
        .reduce((t, r) => t + (r.debit || 0) - (r.credit || 0), 0);
    data.balances = { moniepoint: sum(bal[0]), jaiz: sum(bal[1]), petty: sum(bal[2]) };
    data.moves = s.docs
      .map(snap)
      .filter((x) => !x.division || inV(x.division))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdMs || 0) - (a.createdMs || 0))
      .map(plain);
  }
  if (tab === "bank") {
    const months = lastMonths(18);
    const month = months.includes(q?.month) ? q.month : months[0],
      account = q?.bank === "1010" ? "1010" : "1000";
    const [{ statement, ledger }, rec, bal] = await Promise.all([
      bankMonth(month, account),
      db().collection("bankRecs").doc(`${account}_${month}`).get(),
      db().collection("ledgerBalances").where("account", "==", account).limit(2000).get(),
    ]);
    data.bank = {
      month,
      account,
      months: months.map((m) => ({ value: m, label: monthLabel(m) })),
      statement,
      ledger,
      rec: rec.exists ? rec.data() : null,
      booksClosingKobo: bal.docs
        .map((d) => d.data())
        .filter((r) => r.month <= month)
        .reduce((t, r) => t + (r.debit || 0) - (r.credit || 0), 0),
    };
  }
  if (tab === "count") {
    const [st, sc] = await Promise.all([
      db().collection("stock").limit(500).get(),
      db().collection("stockCounts").limit(100).get(),
    ]);
    data.stock = st.docs
      .map(snap)
      .filter((x) => inV(x.division))
      .map((x) => ({
        id: x.id,
        name: x.name,
        unit: x.unit,
        division: x.division,
        quantity: x.quantity || 0,
        unitCost: x.unitCost || 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    data.counts = sc.docs
      .map(snap)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map(plain);
  }
  const divs = [
    { value: "group", label: "Group (shared)" },
    ...divisions.filter((d) => inV(d.slug)).map((d) => ({ value: d.slug, label: d.name })),
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">Company records</h1>
        <p className="text-muted">
          What the company owns and owes, and every naira between the bank, cash and the owners. Each entry here also
          goes into the ledger.
        </p>
      </div>
      <RecordsView tab={tab} tabs={tabs} data={data} divisions={divs} today={today} />
    </div>
  );
}
