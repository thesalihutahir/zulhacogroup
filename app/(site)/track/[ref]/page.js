import Link from "next/link";
import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequestByRef } from "@/lib/api";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import TrackActions from "@/components/TrackActions";
import { Section, Kicker, Badge } from "@/components/ui";

export const metadata = { title: "Your request", robots: { index: false, follow: false } };

export default async function TrackPage({ params, searchParams }) {
  const ref = decodeURIComponent((await params).ref).toUpperCase();
  const k = (await searchParams)?.k || "";
  const r = await loadRequestByRef(ref);
  if (!r || !(await customerAuth(null, r, k))) {
    return (<Section><h1 className="mb-3">We couldn’t open that request</h1><p className="mb-4 text-slate">The link may be incomplete or out of date.</p><Link className="btn btn-cta" href="/track">Get a new tracking link</Link></Section>);
  }
  const [qs, os, ms, fs] = await Promise.all([
    db().collection("quotes").where("requestId", "==", r.id).get(),
    db().collection("orders").where("requestId", "==", r.id).limit(1).get(),
    db().collection("requests").doc(r.id).collection("messages").get(),
    db().collection("files").where("requestId", "==", r.id).get(),
  ]);
  const quotes = qs.docs.map(snap).filter((q) => ["sent", "accepted", "rejected"].includes(q.status)).sort((a, b) => b.version - a.version);
  const q = quotes[0];
  const order = os.empty ? null : snap(os.docs[0]);
  const messages = ms.docs.map(snap).filter((m) => m.visibility === "customer").sort((a, b) => a.at - b.at);
  const files = fs.docs.map(snap).filter((f) => f.visibility === "customer" && f.status === "clean");
  const events = [...(r.history || []).filter((h) => h.to), ...((order?.history || []).filter((h) => h.to && h.visible !== false))].sort((a, b) => b.at - a.at);
  const label = (s) => ORDER_STATUS[s] || REQUEST_STATUS[s] || s;
  const status = order ? ORDER_STATUS[order.status] : REQUEST_STATUS[r.status];
  const open = q && q.status === "sent" && (!q.validUntil || q.validUntil > Date.now());
  return (
    <div data-division={r.division}>
      <Section className="!pb-4">
        <Kicker>{r.divisionLabel}</Kicker><h1 className="mb-2 break-all">{r.ref}</h1>
        <p className="mb-2">{r.serviceTitle || "Your request"} · submitted {fmtDate(r.createdMs)}</p><Badge>{status}</Badge>
      </Section>
      {q && (
        <Section className="!pt-4"><div className="card">
          <h2 className="mb-3 !text-2xl">Quote (version {q.version})</h2>
          <table className="table"><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead>
            <tbody>{q.items.map((i, n) => <tr key={n}><td>{i.description}</td><td>{i.qty}</td><td>{naira(i.unitPrice)}</td><td>{naira(i.qty * i.unitPrice)}</td></tr>)}</tbody>
            <tfoot><tr><td colSpan={3} className="px-3 py-2 text-right">Total</td><td className="px-3 py-2"><strong>{naira(q.total)}</strong></td></tr></tfoot></table>
          {q.notes && <p className="mt-3 text-slate">{q.notes}</p>}
          <p className="mt-3 text-sm text-slate">{q.status === "accepted" ? "You accepted this quote." : q.status === "rejected" ? "You declined this quote." : q.validUntil ? `Valid until ${fmtDate(q.validUntil).split(",")[0]}.` : ""}</p>
          {order && <p className="mt-2 text-sm">Paid so far: {naira(order.paid)} of {naira(order.total)}. Payment instructions will come from our team.</p>}
        </div></Section>
      )}
      <Section className="!pt-4"><div className="grid gap-6 md:grid-cols-2">
        <div className="card"><h2 className="mb-3 !text-2xl">Progress</h2>
          <ul className="space-y-3">{events.map((e, i) => <li key={i}><strong>{label(e.to)}</strong><br /><span className="text-sm text-slate">{fmtDate(e.at)}{e.note ? ` · ${e.note}` : ""}</span></li>)}</ul></div>
        <div className="card"><h2 className="mb-3 !text-2xl">Messages</h2>
          {messages.length ? <ul className="mb-4 space-y-3">{messages.map((m) => <li key={m.id} className={m.from === "customer" ? "text-right" : ""}><span className="text-xs text-slate">{m.authorName} · {fmtDate(m.at)}</span><br />{m.body}</li>)}</ul> : <p className="mb-4 text-slate">No messages yet.</p>}
          {files.length > 0 && <div className="mb-4"><p className="kicker">Files from us</p><ul>{files.map((f) => <li key={f.id}><a className="underline" href={`/api/files/${f.id}?k=${k}`}>{f.name}</a></li>)}</ul></div>}
          <TrackActions refCode={r.ref} k={k} quoteId={open ? q.id : null} proofWaiting={order?.status === "proof_sent"} />
        </div>
      </div></Section>
    </div>
  );
}
