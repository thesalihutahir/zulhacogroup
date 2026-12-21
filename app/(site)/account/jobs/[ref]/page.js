import { db, snap } from "@/lib/firebase-admin";
import { redirect } from "next/navigation";
import { customerAuth, loadRequestByRef } from "@/lib/api";
import { getSession } from "@/lib/session";
import { REQUEST_STATUS, ORDER_STATUS } from "@/lib/constants";
import { jobStep, owedOn, JOB_STEPS, CLIENT_HINT } from "@/lib/core/job-flow.js";
import { trackKeyFor } from "@/lib/api";
import { statusTone } from "@/lib/status";
import { fmtDate, naira, waLink } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import TrackActions from "@/components/TrackActions";
import FeedbackForm from "@/components/site/FeedbackForm";
import { PageHeader, HeroCard, QuickActions, StatusPill, Figure, RowList, Row, StepTracker } from "@/components/ui/app";
import { Button, Icon } from "@/components/ui/core";
import { WorldMark } from "@/components/theme/WorldSync";
import { qrSvg } from "@/lib/qr";
import { verifyUrl, sigFor } from "@/lib/verify";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your job", robots: { index: false, follow: false } };

/** One job in the client's account: status, quote, proofs, files and messages. Clients follow their jobs here only. */
export default async function JobPage({ params }) {
  const ref = decodeURIComponent((await params).ref).toUpperCase();
  const s = await getSession();
  if (!s || s.staff === true || !s.email) redirect(`/account/login?next=${encodeURIComponent(`/account/jobs/${ref}`)}`);
  const k = "";
  const r = await loadRequestByRef(ref);
  if (!r || !(await customerAuth(null, r, k))) {
    return (
      <div className="wrap pb-10 pt-8">
        <div className="mx-auto max-w-md rounded-card bg-card p-6 text-center shadow-sm">
          <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-warning-bg text-warning-fg">
            <Icon name="lock" size={28} />
          </span>
          <h1 className="mb-2 !text-xl !font-semibold">We couldn’t open that job</h1>
          <p className="mb-6 text-muted">
            It isn’t on this account. Sign in with the email address you gave us for this request.
          </p>
          <Button href="/account/jobs">My jobs</Button>
        </div>
      </div>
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
  const at = jobStep(r, order);
  const status = at.stopped
    ? order
      ? ORDER_STATUS.cancelled
      : REQUEST_STATUS[r.status]
    : at.held
      ? ORDER_STATUS.on_hold
      : JOB_STEPS[at.index].label;
  const owed = order ? owedOn(order) : 0;
  const openInv = (await db().collection("invoices").where("requestId", "==", r.id).get()).docs
    .map(snap)
    .find((i) => ["issued", "part_paid"].includes(i.status));
  const open = q && q.status === "sent" && (!q.validUntil || q.validUntil > Date.now());
  const proofWaiting = order?.status === "proof_sent";
  const signIn = null;
  const askFeedback = order?.status === "completed" && !fb.exists;
  const settings = await getSettings();
  const wa = waLink(settings.whatsapp, `Hello Zulhaco, I'm asking about ${r.ref}.`);
  const card = "rounded-card bg-card p-5 shadow-sm sm:p-6";
  return (
    <div data-world={r.division} className="wrap pb-10 pt-4">
      <WorldMark world={r.division} />
      <PageHeader title="Your request" sub={r.divisionLabel} back="/account/jobs" backLabel="My jobs" />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:gap-6">
        <div className="space-y-4">
          <HeroCard>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-on-band/75">Reference</p>
                <p className="break-all text-2xl font-semibold tracking-tight">{r.ref}</p>
              </div>
              <span className="rounded-full bg-on-band/15 px-3 py-1 text-sm font-medium">{status}</span>
            </div>
            <p className="mt-2 text-sm text-on-band/80">
              {r.serviceTitle || "Your request"} · sent {fmtDate(r.createdMs)}
            </p>
            {!at.stopped && (
              <div className="mt-5">
                <StepTracker steps={JOB_STEPS.map((x) => x.label)} current={at.index} onBand />
                <p className="mt-3 text-sm text-on-band/80">
                  {CLIENT_HINT[at.step]}
                  {order?.dueDate && at.index < 5 ? ` Due ${order.dueDate}.` : ""}
                </p>
              </div>
            )}
          </HeroCard>

          {(open || proofWaiting) && (
            <div className="flex items-center gap-3 rounded-card bg-warning-bg p-4 text-warning-fg">
              <Icon name="bell" />
              <p>{proofWaiting ? "Your proof is ready for approval." : "Your quote is ready for your response."}</p>
            </div>
          )}

          <QuickActions
            items={[
              wa && { icon: "whatsapp", label: "WhatsApp", href: wa, external: true },
              settings.phones?.[0] && { icon: "phone", label: "Call us", href: `tel:${settings.phones[0]}` },
              q && { icon: "file", label: "Quote PDF", href: `/quote/${r.ref}?k=${k}` },
              { icon: "mail", label: "Contact", href: "/contact" },
            ].filter(Boolean)}
          />

          {openInv && owed > 0 && at.step !== "quote" && (
            <section className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <div>
                <h2 className="!text-lg !font-semibold">To pay: {naira(owed)}</h2>
                <p className="text-sm text-muted">Invoice {openInv.number}</p>
              </div>
              <Button href={`/invoice/${encodeURIComponent(openInv.number)}/pay?k=${trackKeyFor(r)}`} icon="card">
                Pay now
              </Button>
            </section>
          )}
          {["ready", "delivered"].includes(order?.status) && (
            <section className={`${card} text-center`}>
              <h2 className="!text-lg !font-semibold">Your collection code</h2>
              <p className="mt-1 text-sm text-muted">
                Your job is ready. Show this code at our office and we will hand it over.
              </p>
              <div
                className="mx-auto mt-4 w-48 rounded-card bg-white p-3"
                dangerouslySetInnerHTML={{ __html: await qrSvg(verifyUrl("o", order.ref)) }}
              />
              <p className="mt-3 font-mono text-sm tracking-wider">
                {order.ref} · {sigFor("o", order.ref)}
              </p>
              <p className="mt-4 text-sm text-muted">
                Delivered to you instead? Confirm here once it is in your hands.
              </p>
              <div className="mt-3 flex justify-center">
                <TrackActions refCode={r.ref} k={k} quoteId={null} proofWaiting={false} signIn={signIn} canConfirm />
              </div>
            </section>
          )}
          {order && (
            <section className={card}>
              <h2 className="mb-4 !text-lg !font-semibold">Money</h2>
              <dl className="grid grid-cols-3 gap-3">
                {[
                  ["Total", order.total],
                  ["Paid", order.paid],
                  ["Still to pay", owed],
                ].map(([l, v]) => (
                  <div key={l}>
                    <dt className="text-sm text-muted">{l}</dt>
                    <dd className="tabular-nums font-medium">{naira(v)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {q && (
            <section className={card}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="!text-lg !font-semibold">Quote · version {q.version}</h2>
                <StatusPill tone={statusTone("quote", q.status)}>
                  {q.status === "sent" ? "Awaiting you" : q.status === "accepted" ? "Accepted" : "Declined"}
                </StatusPill>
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
                    <p className="shrink-0 tabular-nums">{naira(i.qty * i.unitPrice)}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-1 flex items-center justify-between border-t border-line pt-4">
                <span className="text-muted">Total</span>
                <Figure value={q.total} format="naira" size="md" />
              </div>
              {q.notes && <p className="mt-3 rounded-row bg-panel p-3 text-sm text-muted">{q.notes}</p>}
              {q.status === "sent" && q.validUntil && (
                <p className="mt-3 text-sm text-muted">Valid until {fmtDate(q.validUntil).split(",")[0]}.</p>
              )}
              {open && (
                <div className="mt-5 border-t border-line pt-5">
                  <TrackActions refCode={r.ref} k={k} quoteId={q.id} proofWaiting={false} signIn={signIn} />
                </div>
              )}
            </section>
          )}
          <section className={card}>
            <h2 className="mb-4 !text-lg !font-semibold">Timeline</h2>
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
          </section>
        </div>

        <div className="space-y-4">
          <section className={card}>
            <h2 className="mb-4 !text-lg !font-semibold">Messages</h2>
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
              <RowList label="Files" className="mb-5">
                {files.map((f) => (
                  <Row key={f.id} href={`/api/files/${f.id}?k=${k}`} icon="download" title={f.name} />
                ))}
              </RowList>
            )}
            <TrackActions refCode={r.ref} k={k} quoteId={null} proofWaiting={proofWaiting} signIn={signIn} />
          </section>
          {askFeedback && <FeedbackForm refCode={r.ref} k={k} />}
        </div>
      </div>
    </div>
  );
}
