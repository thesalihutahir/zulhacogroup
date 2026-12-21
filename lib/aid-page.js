import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { AID_FUNDS } from "@/lib/constants";

/** Aid funds: raised (confirmed online donations), spent (approved or paid Aid expenses) and balance per fund,
 *  and the top 25 donors. Returns { denied } without donations:view. */
export async function loadAid(staff) {
  if (!can(staff, "donations:view")) return { denied: true };
  const showDonors = can(staff, "donations:manage");
  const [ds, es] = await Promise.all([
    db().collection("donations").orderBy("createdAt", "desc").limit(1000).get(),
    db().collection("expenses").where("division", "==", "aid").limit(500).get(),
  ]);
  const gifts = ds.docs.map(snap).filter((d) => d.status === "success"),
    spend = es.docs.map(snap).filter((e) => ["approved", "paid"].includes(e.status));
  const funds = AID_FUNDS.map((f) => {
    const raised = gifts.filter((g) => (g.fund || "General") === f).reduce((s, g) => s + g.amount, 0),
      spent = spend.filter((e) => (e.fund || "General") === f).reduce((s, e) => s + e.amount, 0);
    return { f, raised, spent, balance: raised - spent };
  });
  const raised = funds.reduce((s, x) => s + x.raised, 0),
    spent = funds.reduce((s, x) => s + x.spent, 0);
  const donors = Object.values(
    gifts.reduce((m, g) => {
      const k = g.email || g.reference,
        e =
          m[k] ||
          (m[k] = {
            key: k,
            id: k,
            name: g.anonymous ? "Anonymous" : g.name || (showDonors ? g.email : "Donor"),
            email: g.email,
            total: 0,
            count: 0,
            last: 0,
            anonymous: !!g.anonymous,
          });
      e.total += g.amount;
      e.count++;
      e.last = Math.max(e.last, g.createdAt || 0);
      return m;
    }, {})
  )
    .sort((a, b) => b.total - a.total)
    .slice(0, 25)
    // without donations:manage the email never leaves the server
    .map((d) => (showDonors ? d : { ...d, email: undefined }));
  return { funds, raised, spent, gifts: gifts.length, donors, showDonors };
}

/** The latest 200 donations and the confirmed total among them. Returns { denied } without donations:view. */
export async function loadDonations(staff) {
  if (!can(staff, "donations:view")) return { denied: true };
  const s = await db().collection("donations").orderBy("createdAt", "desc").limit(200).get();
  const rows = s.docs.map(snap);
  const total = rows.filter((r) => r.status === "success").reduce((a, r) => a + r.amount, 0);
  return { rows, total };
}

/** Customers' privacy requests, newest first. Returns { denied } without customers:privacy. */
export async function loadPrivacy(staff) {
  if (!can(staff, "customers:privacy")) return { denied: true };
  const requests = (await db().collection("privacyRequests").limit(100).get()).docs
    .map(snap)
    .sort((a, b) => b.createdMs - a.createdMs)
    .map((r) => ({ id: r.id, email: r.email, status: r.status, createdMs: r.createdMs }));
  return { requests };
}
