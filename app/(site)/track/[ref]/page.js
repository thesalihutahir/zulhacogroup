import Link from "next/link";
import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequestByRef, customerEmail } from "@/lib/api";
import { ownsRequest, isAssisted } from "@/lib/core/customer-access.js";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { fmtDate, naira } from "@/lib/format";
import TrackActions from "@/components/TrackActions";
import OrderProgress from "@/components/site/OrderProgress";
import FeedbackForm from "@/components/site/FeedbackForm";
import { Block } from "@/components/site/parts";
import { Badge, Button, Icon } from "@/components/ui/core";
import { WorldMark } from "@/components/theme/WorldSync";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your request", robots: { index: false, follow: false } };

export default async function TrackPage({ params, searchParams }) {
  const ref = decodeURIComponent((await params).ref).toUpperCase();
  const k = (await searchParams)?.k || "";
  const r = await loadRequestByRef(ref);
  if (!r || !(await customerAuth(null, r, k))) {
    return (
      <Block>
        <div className="mx-auto max-w-md text-center">
          <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-warning-bg text-warning-fg">
            <Icon name="lock" size={28} />
          </span>
          <h1 className="mb-3 !text-3xl">We couldn’t open that request</h1>
          <p className="mb-6 text-muted">The link may be incomplete or out of date.</p>
          <Button href="/track" icon="arrow">
            Get a new tracking link
          </Button>
        </div>
      </Block>
    );
  }
  const [qs, os, ms, fs, fb] = await Promise.all([
    db().collection("quotes").where("requestId", "==", r.id).get(),
    db().collection("orders").where("requestId", "==", r.id).limit(1).get(),
    db().collection("requests").doc(r.id).collection("messages").get(),
    db().collection("files").where("requestId", "==", r.id).get(),
    db().collection("testimonials").doc(r.id).get(),
  ]);
  const quotes = qs.docs
    .map(snap)
    .filter((q) => ["sent", "accepted", "rejected"].includes(q.status))
    .sort((a, b) => b.version - a.version);
  const q = quotes[0];
  const order = os.empty ? null : snap(os.docs[0]);
  const messages = ms.docs
    .map(snap)
    .filter((m) => m.visibility === "customer")
    .sort((a, b) => a.at - b.at);
  const files = fs.docs.map(snap).filter((f) => f.visibility === "customer" && f.status === "clean");
  const events = [
    ...(r.history || []).filter((h) => h.to),
    ...(order?.history || []).filter((h) => h.to && h.visible !== false),
  ].sort((a, b) => b.at - a.at);
  const label = (s) => ORDER_STATUS[s] || REQUEST_STATUS[s] || s;
  const status = order ? ORDER_STATUS[order.status] : REQUEST_STATUS[r.status];
  const tone = order ? statusTone("order", order.status) : statusTone("request", r.status);
  const open = q && q.status === "sent" && (!q.validUntil || q.validUntil > Date.now());
  const proofWaiting = order?.status === "proof_sent";
  const signIn =
    !ownsRequest(r, await customerEmail()) && !isAssisted(r)
      ? `/account/login?next=${encodeURIComponent(`/track/${r.ref}?k=${k}`)}`
      : null;
  const askFeedback = order?.status === "completed" && !fb.exists;
  return (
    <div data-world={r.division}>
      <WorldMark world={r.division} />
      <Block className="!pb-6">
        <div className="animate-fade-up">
          <p className="kicker">{r.divisionLabel}</p>
          <h1 className="mb-3 break-all !text-[clamp(1.8rem,5vw,2.8rem)]">{r.ref}</h1>
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={tone} dot>
              {status}
            </Badge>
            <span className="text-sm text-muted">
              {r.serviceTitle || "Your request"} · submitted {fmtDate(r.createdMs)}
            </span>
          </div>
        </div>
        {(open || proofWaiting) && (
          <div className="mt-6 flex items-center gap-3 rounded-2xl bg-warning-bg p-4 text-warning-fg animate-fade-up">
            <Icon name="bell" />
            <p>{proofWaiting ? "Your proof is ready for approval." : "Your quote is ready for your response."}</p>
          </div>
        )}
      </Block>

      <section className="pb-16">
        <div className="wrap grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            {order && (
              <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line">
                <h2 className="mb-5 !text-xl">Order progress</h2>
                <OrderProgress division={r.division} status={order.status} />
                <p className="mt-6 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-4 text-sm text-muted">
                  <span>Total {naira(order.total)}</span>
                  <span>Paid {naira(order.paid)}</span>
                  <span>Balance {naira(order.total - order.paid)}</span>
                  {order.dueDate && <span>Due {order.dueDate}</span>}
                </p>
              </div>
            )}
            {q && (
              <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="!text-xl">Quote · version {q.version}</h2>
                  <Badge tone={statusTone("quote", q.status)}>
                    {q.status === "sent" ? "Awaiting your response" : q.status === "accepted" ? "Accepted" : "Declined"}
                  </Badge>
                </div>
                <ul className="divide-y divide-line">
                  {q.items.map((i, n) => (
                    <li key={n} className="flex items-start justify-between gap-4 py-3">
                      <div>
                        <p>{i.description}</p>
                        <p className="text-sm text-muted">
                          {i.qty} × {naira(i.unitPrice)}
                        </p>
                      </div>
                      <p className="shrink-0">{naira(i.qty * i.unitPrice)}</p>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex items-center justify-between border-t border-line pt-4 text-lg">
                  <span>Total</span>
                  <strong className="font-normal">{naira(q.total)}</strong>
                </div>
                {q.notes && <p className="mt-3 rounded-xl bg-panel/60 p-3 text-sm text-muted">{q.notes}</p>}
                {q.status === "sent" && q.validUntil && (
                  <p className="mt-3 text-sm text-muted">Valid until {fmtDate(q.validUntil).split(",")[0]}.</p>
                )}
                <a
                  href={`/quote/${r.ref}?k=${k}`}
                  className="mt-3 inline-flex items-center gap-1.5 text-sm text-link underline"
                >
                  <Icon name="file" size={15} />
                  Print or save as PDF
                </a>
                {open && (
                  <div className="mt-5 border-t border-line pt-5">
                    <TrackActions refCode={r.ref} k={k} quoteId={q.id} proofWaiting={false} signIn={signIn} />
                  </div>
                )}
              </div>
            )}
            <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line">
              <h2 className="mb-4 !text-xl">Timeline</h2>
              <ol className="relative space-y-5 border-l border-line pl-6">
                {events.map((e, i) => (
                  <li key={i} className="relative">
                    <span
                      className={`absolute -left-[31px] top-1.5 h-3 w-3 rounded-full ${i === 0 ? "bg-primary ring-4 ring-primary/25" : "bg-line"}`}
                    />
                    <p>{label(e.to)}</p>
                    <p className="text-sm text-muted">
                      {fmtDate(e.at)}
                      {e.note ? ` · ${e.note}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl bg-card p-6 shadow-sm ring-1 ring-line">
              <h2 className="mb-4 !text-xl">Messages</h2>
              {messages.length ? (
                <ul className="mb-5 space-y-3">
                  {messages.map((m) => (
                    <li key={m.id} className={`flex ${m.from === "customer" ? "justify-end" : ""}`}>
                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-2.5 ${m.from === "customer" ? "bg-primary text-on-primary" : "bg-panel"}`}
                      >
                        <p className="whitespace-pre-wrap">{m.body}</p>
                        <p className={`mt-1 text-xs ${m.from === "customer" ? "text-on-primary/75" : "text-muted"}`}>
                          {m.authorName} · {fmtDate(m.at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-5 text-muted">No messages yet.</p>
              )}
              {files.length > 0 && (
                <div className="mb-5">
                  <ul className="space-y-1">
                    {files.map((f) => (
                      <li key={f.id}>
                        <a
                          className="inline-flex items-center gap-2 text-link underline"
                          href={`/api/files/${f.id}?k=${k}`}
                        >
                          <Icon name="download" size={16} />
                          {f.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <TrackActions refCode={r.ref} k={k} quoteId={null} proofWaiting={proofWaiting} signIn={signIn} />
            </div>
            {askFeedback && <FeedbackForm refCode={r.ref} k={k} />}
            <p className="text-center text-sm text-muted">
              Need help?{" "}
              <Link href="/contact" className="underline">
                Contact us
              </Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
