import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadJobPage } from "@/lib/job-page";
import { REQUEST_STATUS, ARTWORK_STATUS } from "@/lib/constants";
import { fmtDate, naira, waLink } from "@/lib/format";
import { shortDay } from "@/lib/core/jobs-list.js";
import PayButton from "@/components/admin/jobs/PayButton";
import { Lines } from "@/components/admin/jobs/parts";
import { RequestActions, QuoteEditor, StaffUpload, OrderActions } from "@/components/admin/forms";
import InvoicePanel from "@/components/admin/finance/InvoicePanel";
import JobNow from "@/components/admin/JobNow";
import JobTabs from "@/components/admin/JobTabs";
import ChatBox from "@/components/admin/ChatBox";
import { StepTracker, PageHeader } from "@/components/ui/app";
import { Badge, Button, Icon } from "@/components/ui/core";

export const metadata = { title: "Job" };

const card = "rounded-card bg-card p-5 shadow-sm";

/** One job from request to handover, as steps. Old request and order links open this page too. */
export default async function JobPage({ params, searchParams }) {
  const staff = await requireStaff();
  const { id } = await params;
  const q = (await searchParams) || {};
  const page = await loadJobPage(staff, id);
  if (!page) notFound();
  const { r, quotes, order, orderPage: op, messages, files, priceList, label, step, steps, owed, history, can } = page;
  const fileTone = { clean: "success", pending: "warning", infected: "danger", rejected: "danger" };
  const openInvoice = op?.invoices.find((i) => ["issued", "part_paid"].includes(i.status));
  const stepLabel = steps[step.index]?.label;
  const due = order?.dueDate || r.deadline,
    what = order?.summary || r.summary || r.serviceTitle || r.divisionLabel;
  // Everything the payment sheet needs. `start`: what is usually paid before work begins.
  const pay =
    order && owed > 0 && can.pay && !step.stopped
      ? { orderId: order.id, name: r.contact.name, what, owed, start: order.paid ? 0 : page.startAmount }
      : null;

  const quoteEditor = (
    <QuoteEditor
      requestId={id}
      quotes={quotes}
      hasOrder={false}
      canCreate={page.canCreateQuote}
      isDirector={can.director}
      priceList={priceList}
      pricingRules={page.pricingRules}
      what={r.summary || ""}
    />
  );
  const details = (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={card}>
        <h3 className="mb-2">Client</h3>
        <p>
          {r.contact.name}
          {r.contact.organisation ? ` · ${r.contact.organisation}` : ""}
        </p>
        <p>
          <a href={`tel:${r.contact.phone}`}>{r.contact.phone}</a>
        </p>
        {r.contact.email && (
          <p>
            <a href={`mailto:${r.contact.email}`}>{r.contact.email}</a>
          </p>
        )}
        {r.city && <p className="text-slate">{r.city}</p>}
      </div>
      <div className={card}>
        <h3 className="mb-2">What they asked for</h3>
        <dl className="grid gap-2 text-sm">
          {Object.entries(r.answers || {})
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt className="text-slate">{label(k)}</dt>
                <dd className="whitespace-pre-wrap">{v}</dd>
              </div>
            ))}
          {r.artworkStatus && (
            <div>
              <dt className="text-slate">Artwork</dt>
              <dd>{ARTWORK_STATUS[r.artworkStatus]}</dd>
            </div>
          )}
          {due && (
            <div>
              <dt className="text-slate">Needed by</dt>
              <dd>{shortDay(due)}</dd>
            </div>
          )}
          <div>
            <dt className="text-slate">How they get it</dt>
            <dd>
              {(order?.delivery?.method || r.delivery) === "collection" ? "They collect it" : "We deliver it"}
              {order?.delivery?.address ? ` · ${order.delivery.address}` : ""}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );

  const filesTab = (
    <div className={card}>
      {files.length ? (
        <ul className="space-y-2 text-sm">
          {files.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {f.status === "clean" ? (
                  <a className="underline" href={`/api/files/${f.id}`}>
                    {f.name}
                  </a>
                ) : (
                  f.name
                )}
                <span className="text-slate">
                  {" "}
                  · {f.kind === "proof" ? "proof" : f.source === "customer" ? "from the client" : "from staff"}
                  {f.visibility === "customer" && f.source !== "customer" ? " · shared" : ""}
                </span>
              </span>
              <Badge tone={fileTone[f.status]}>{f.status}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate">No files.</p>
      )}
      {files.some((f) => f.status === "pending") && (
        <p className="mt-2 text-sm text-slate">Files still being checked for viruses cannot be opened yet.</p>
      )}
      {can.chat && (
        <div className="mt-4 border-t border-ink/10 pt-4">
          <p className="mb-1 text-sm text-muted">Attach a file</p>
          <StaffUpload requestId={id} />
        </div>
      )}
    </div>
  );

  const chatTab = (
    <div className={card}>
      {messages.length ? (
        <ul className="mb-4 space-y-3 text-sm">
          {messages.map((m) => (
            <li key={m.id} className={m.visibility === "internal" ? "rounded-lg bg-cta/20 p-2" : ""}>
              <span className="text-xs text-slate">
                {m.authorName} · {fmtDate(m.at)} ·{" "}
                {m.visibility === "internal" ? "team note" : m.from === "customer" ? "client" : "sent to client"}
              </span>
              <br />
              <span className="whitespace-pre-wrap">{m.body}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-slate">No messages yet.</p>
      )}
      {can.chat && <ChatBox requestId={id} />}
    </div>
  );

  const moneyTab = op?.showInvoices && (
    <InvoicePanel
      order={{ id: order.id, ref: order.ref, total: order.total }}
      invoices={op.invoices}
      canCreate={op.canCreateInvoice}
      canVoid={op.canVoid}
      canPay={op.canPay}
      defaults={op.defaults}
    />
  );

  const historyTab = (
    <div className={card}>
      <ul className="space-y-1 text-sm">
        {history.map((h, i) => (
          <li key={i}>
            <span className="text-slate">
              {fmtDate(h.at)} · {h.by}
            </span>{" "}
            {h.label ? `Moved to ${h.label}.` : ""} {h.note}
          </li>
        ))}
      </ul>
    </div>
  );

  // Rare cases only: reassign, drop a request, put a job on hold or cancel it, change the delivery details.
  const moreTab = (
    <div className="grid gap-4 lg:grid-cols-2">
      {can.assign && (
        <RequestActions
          id={id}
          status={r.status}
          assignedTo={r.assignedTo}
          staffList={page.staffList}
          chat={false}
          title="Sales person and request status"
        />
      )}
      {order && op?.canWrite && (
        <OrderActions
          order={{
            id: order.id,
            division: order.division,
            status: order.status,
            dueDate: order.dueDate,
            delivery: order.delivery,
          }}
        />
      )}
    </div>
  );

  const tabs = [
    { id: "details", label: "Details", body: details },
    { id: "chat", label: "Messages", badge: messages.length || null, body: chatTab },
    { id: "files", label: "Files", badge: files.length || null, body: filesTab },
    op?.showInvoices && { id: "money", label: "Bills", body: moneyTab },
    { id: "history", label: "History", body: historyTab },
    (can.assign || op?.canWrite) && { id: "more", label: "More", body: moreTab },
  ].filter(Boolean);

  const round =
    "grid h-11 w-11 place-items-center rounded-full bg-card text-fg no-underline shadow-sm transition-transform active:scale-95";
  return (
    <div>
      <PageHeader
        title={r.contact.name}
        sub={`Job ${r.ref}. ${r.assisted ? "Recorded" : "Sent online"} ${fmtDate(r.createdMs)}`}
        back="/admin/jobs"
        backLabel="Jobs"
        action={
          <div className="flex items-center gap-2">
            {r.contact.phone && (
              <>
                <a href={`tel:${r.contact.phone}`} aria-label={`Call ${r.contact.name}`} className={round}>
                  <Icon name="phone" size={20} />
                </a>
                <a
                  href={waLink(
                    r.contact.phone,
                    `Hello ${r.contact.name.split(" ")[0]}, this is Zulhaco about ${r.ref}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`WhatsApp ${r.contact.name}`}
                  className={round}
                >
                  <Icon name="whatsapp" size={20} />
                </a>
              </>
            )}
            {order && (
              <a href={`/admin/orders/${order.id}/label`} aria-label="Print the job label" className={round}>
                <Icon name="printer" size={20} />
              </a>
            )}
          </div>
        }
      />
      <div className="space-y-4">
        <div className={card}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              {what}
              {due ? `. Due ${shortDay(due)}` : ""}
            </p>
            {(step.stopped || step.held) && (
              <Badge tone={step.stopped ? "danger" : "warning"} dot>
                {step.stopped ? (order ? "Cancelled" : REQUEST_STATUS[r.status]) : "On hold"}
              </Badge>
            )}
          </div>
          <StepTracker steps={steps.map((s) => s.label)} current={step.index} />
          <p className="sr-only">Now on {stepLabel}</p>
        </div>

        <div className={order ? "grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start" : "space-y-4"}>
          {order && (
            <div className={`${card} lg:order-2`}>
              <Lines
                rows={[
                  ["Total", naira(order.total)],
                  ["Paid", naira(order.paid)],
                  ["Still owed", owed > 0 ? naira(owed) : "Nothing", true],
                ]}
              />
              {pay && <PayButton job={pay} start={q.pay === "1"} block className="mt-4" />}
              {op?.pays.length > 0 && (
                <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                  {op.pays.map((p) => (
                    <li key={p.id} className="flex justify-between gap-3">
                      <span className="text-muted">
                        {fmtDate(p.at)}, {p.recordedBy}
                      </span>
                      <span className="font-medium tabular-nums">{naira(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-sm text-muted">
                Front desk: {r.assignedName || "nobody yet"}. Production:{" "}
                {order.productionAssigned ? order.assignedName : "nobody yet"}.
              </p>
            </div>
          )}
          <div className="min-w-0 space-y-4">
            {!step.stopped && (
              <JobNow
                requestId={id}
                step={step.step}
                order={
                  order
                    ? { id: order.id, status: order.status, debt: !!order.debt, closedHow: order.closedHow || null }
                    : null
                }
                owed={owed}
                proofs={page.proofs.length}
                can={can}
                invoice={openInvoice ? { number: openInvoice.number, total: openInvoice.total } : null}
                quote={page.quoteOut}
              />
            )}
            {page.showQuotes &&
              !order &&
              (page.quoteOut ? (
                <details className="group">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-2 font-medium text-link [&::-webkit-details-marker]:hidden">
                    Change the price
                    <Icon name="down" size={16} className="transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-2">{quoteEditor}</div>
                </details>
              ) : (
                quoteEditor
              ))}
            <JobTabs tabs={tabs} start={step.step === "design" && messages.length ? "chat" : "details"} />
          </div>
        </div>
      </div>
    </div>
  );
}
