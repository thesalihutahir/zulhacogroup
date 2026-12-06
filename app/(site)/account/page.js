import { db, snap } from "@/lib/firebase-admin";
import { requireCustomer } from "@/lib/session";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { fmtDate } from "@/lib/format";
import AccountDashboard from "@/components/AccountDashboard";
import { SignOutButton } from "@/components/AccountAuth";
import { Block } from "@/components/site/parts";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false } };
export default async function Account() {
  const me = await requireCustomer();
  const [rs, os, cd] = await Promise.all([db().collection("requests").where("customerEmail", "==", me.email).get(), db().collection("orders").where("customerEmail", "==", me.email).get(), db().collection("customers").doc(me.email.replace(/\//g, "_")).get()]);
  const orders = Object.fromEntries(os.docs.map((d) => [d.data().requestId, snap(d)]));
  const name = cd.exists ? cd.data().name : "";
  const rows = rs.docs.map(snap).sort((a, b) => b.createdMs - a.createdMs).map((r) => {
    const o = orders[r.id], done = o ? ["completed", "cancelled"].includes(o.status) : ["lost", "closed"].includes(r.status);
    return { id: r.id, ref: r.ref, division: r.division, divisionLabel: r.divisionLabel, serviceTitle: r.serviceTitle || "", date: fmtDate(r.createdMs).split(",")[0], status: o ? ORDER_STATUS[o.status] : REQUEST_STATUS[r.status], tone: o ? statusTone("order", o.status) : statusTone("request", r.status), state: done ? "done" : "open" };
  });
  return (
    <Block>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 animate-fade-up">
        <div><p className="kicker">My account</p><h1 className="!text-[clamp(1.8rem,5vw,2.8rem)]">{name ? `Hello, ${name.split(" ")[0]}.` : "Your requests."}</h1><p className="text-muted">{me.email}</p></div>
        <div className="flex flex-wrap gap-2"><Button href="/request-quote" icon="plus" size="sm">New request</Button><Button href="/account/profile" variant="outline" size="sm" icon="user">Profile</Button><SignOutButton /></div>
      </div>
      <AccountDashboard rows={rows} />
    </Block>
  );
}
