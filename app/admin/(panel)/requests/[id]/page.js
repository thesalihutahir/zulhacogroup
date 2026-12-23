import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadJobPage } from "@/lib/job-page";
import { REQUEST_STATUS, ARTWORK_STATUS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import { RequestActions, QuoteEditor, StaffUpload, OrderActions } from "@/components/admin/forms";
import InvoicePanel from "@/components/admin/finance/InvoicePanel";
import JobNow from "@/components/admin/JobNow";
import JobTabs from "@/components/admin/JobTabs";
import ChatBox from "@/components/admin/ChatBox";
import { StepTracker } from "@/components/ui/app";
import { Badge, Button } from "@/components/ui/core";

export const metadata = { title: "Job" };

const card = "rounded-card bg-card p-5 shadow-sm";

/** One job from request to handover, as steps (decided 21 Dec 2026). /admin/orders/[id] opens this page too. */
export default async function JobPage({ params }) {
  const staff = await requireStaff();
  const { id } = await params;
  const page = await loadJobPage(staff, id);
  if (!page) notFound();
  const { r, quotes, order, orderPage: op, messages, files, priceList, label, step, steps, owed, history, can } = page;
  const fileTone = { clean: "success", pending: "warning", infected: "danger", rejected: "danger" };
  const openInvoice = op?.invoices.find((i) => ["issued", "part_paid"].includes(i.status));
  const stepLabel = steps[step.index]?.label;

  const details = (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={card}>
        <h3 className="mb-2">Client</h3>
        <p>
          {r.contact.name}
          {r.contact.organisation ? ` · ${r.contact.organisation}` : ""}
        </p>
        <p>
          <a href={`tel:${r.contact.phone}`}>{r.contact.phone}</a> ·{" "}
          <a href={`mailto:${r.contact.email}`}>{r.contact.email}</a>
        </p>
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
          {(order?.dueDate || r.deadline) && (
            <div>
              <dt className="text-slate">Needed by</dt>
              <dd>{order?.dueDate || r.deadline}</dd>
            </div>
          )}
          <div>
            <dt className="text-slate">Delivery</dt>
            <dd>
              {(order?.delivery?.method || r.delivery) === "collection" ? "Collection" : "Delivery"}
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

  const moneyTab = order ? (
    <div className="space-y-4">
      <div className={card}>
        <p>
          Total {naira(order.total)} · Paid {naira(order.paid)} · <strong>Still to pay {naira(owed)}</strong>
        </p>
        {op?.pays.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {op.pays.map((p) => (
              <li key={p.id}>
                {fmtDate(p.at)} · {naira(p.amount)} · {p.method}
                {p.reference ? ` · ${p.reference}` : ""} <span className="text-slate">({p.recordedBy})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {op?.showInvoices && (
        <InvoicePanel
          order={{ id: order.id, ref: order.ref, total: order.total }}
          invoices={op.invoices}
          canCreate={op.canCreateInvoice}
          canVoid={op.canVoid}
          canPay={op.canPay}
          defaults={op.defaults}
        />
      )}
    </div>
  ) : (
    <p className={`${card} text-slate`}>Nothing to pay until the client accepts a quote.</p>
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
          canPay={false}
        />
      )}
    </div>
  );

  const tabs = [
    { id: "details", label: "Details", body: details },
    { id: "chat", label: "Chat", badge: messages.length || null, body: chatTab },
    { id: "files", label: "Files", badge: files.length || null, body: filesTab },
    { id: "money", label: "Money", body: moneyTab },
    { id: "history", label: "History", body: historyTab },
    (can.assign || op?.canWrite) && { id: "more", label: "More", body: moreTab },
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/requests" className="text-sm underline">
            ← Requests
          </Link>
          <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">{r.ref}</h1>
          <p className="text-slate">
            {r.contact.name} · {r.divisionLabel}
            {r.serviceTitle ? ` · ${r.serviceTitle}` : ""} · {fmtDate(r.createdMs)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={step.stopped ? "danger" : step.held ? "warning" : "info"} dot>
            {step.stopped ? (order ? "Cancelled" : REQUEST_STATUS[r.status]) : step.held ? "On hold" : stepLabel}
          </Badge>
          {order && (
            <Button href={`/admin/orders/${order.id}/label`} size="sm" variant="outline" icon="qr">
              Job label
            </Button>
          )}
        </div>
      </div>

      <div className={card}>
        <StepTracker steps={steps.map((s) => s.label)} current={step.index} />
        <p className="mt-4 text-sm text-muted">
          Sales: {r.assignedName || "not assigned yet"}
          {order ? ` · Production: ${order.productionAssigned ? order.assignedName : "after payment"}` : ""}
        </p>
      </div>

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
        />
      )}

      {page.showQuotes && (step.step === "quote" || !order) && (
        <QuoteEditor
          requestId={id}
          quotes={quotes}
          hasOrder={!!order}
          canCreate={page.canCreateQuote}
          isDirector={can.director}
          priceList={priceList}
          pricingRules={page.pricingRules}
        />
      )}

      <JobTabs tabs={tabs} start={step.step === "design" && messages.length ? "chat" : "details"} />
    </div>
  );
}
