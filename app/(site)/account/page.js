import Link from "next/link";
import { db, snap } from "@/lib/firebase-admin";
import { requireCustomer } from "@/lib/session";
import { trackUrl } from "@/lib/api";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { SignOutButton } from "@/components/AccountAuth";
import { Section, Kicker, Badge, Empty, LinkButton } from "@/components/ui";

export const metadata = { title: "My account", robots: { index: false } };
export default async function Account() {
  const me = await requireCustomer();
  const [rs, os] = await Promise.all([db().collection("requests").where("customerEmail", "==", me.email).get(), db().collection("orders").where("customerEmail", "==", me.email).get()]);
  const orders = Object.fromEntries(os.docs.map((d) => [d.data().requestId, snap(d)]));
  const rows = rs.docs.map(snap).sort((a, b) => b.createdMs - a.createdMs);
  return (
    <Section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><Kicker>My account</Kicker><h1>Your requests</h1><p className="text-slate">{me.email}</p></div><SignOutButton /></div>
      {rows.length ? (
        <div className="space-y-3">{rows.map((r) => (
          <Link key={r.id} href={`/track/${r.ref}`} className="card block no-underline" data-division={r.division}>
            <div className="flex flex-wrap items-center justify-between gap-2"><strong>{r.ref}</strong><Badge>{orders[r.id] ? ORDER_STATUS[orders[r.id].status] : REQUEST_STATUS[r.status]}</Badge></div>
            <p className="text-slate">{r.divisionLabel}{r.serviceTitle ? ` · ${r.serviceTitle}` : ""} · {fmtDate(r.createdMs)}</p>
          </Link>))}</div>
      ) : <Empty>No requests yet for this email address.</Empty>}
      <div className="mt-6"><LinkButton href="/request-quote" cta>New request</LinkButton></div>
    </Section>
  );
}
