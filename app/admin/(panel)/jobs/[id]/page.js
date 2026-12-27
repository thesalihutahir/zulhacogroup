import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadJobPage } from "@/lib/job-page";
import { REQUEST_STATUS, ARTWORK_STATUS } from "@/lib/constants";
import { fmtWhen, naira, waLink } from "@/lib/format";
import { METHOD_LABEL } from "@/lib/core/counter.js";
import { shortDay } from "@/lib/core/jobs-list.js";
import PayButton from "@/components/admin/jobs/PayButton";
import { Lines } from "@/components/admin/jobs/parts";
import { RequestActions, QuoteEditor, StaffUpload, OrderActions } from "@/components/admin/forms";
import InvoicePanel from "@/components/admin/finance/InvoicePanel";
import JobNow from "@/components/admin/JobNow";
import JobRows from "@/components/admin/jobs/JobRows";
import PageHead from "@/components/shell/PageHead";
import { Item, Items } from "@/components/ui/rows";
import ChatBox from "@/components/admin/ChatBox";
import { StepTracker } from "@/components/ui/app";
import { Badge, Button, Icon } from "@/components/ui/core";

export const metadata = { title: "Job" };

const card = "rounded-card bg-card p-[18px] shadow-sm lg:p-6";
const count = (n, one, more) => (n === 1 ? `1 ${one}` : `${n} ${more}`);

/** One job from request to handover, as steps. Old request and order links open this page too. */
export default async function JobPage({ params, searchParams }) {
  const staff = await requireStaff();
  const { id } = await params;
  const q = (await searchParams) || {};
  const page = await loadJobPage(staff, id);
  if (!page) notFound();
  const { r, quotes, order, orderPage: op, messages, files, priceList, label, step, steps, owed, history, can } = page;
  const openInvoice = op?.invoices.find((i) => ["issued", "part_paid"].includes(i.status));
  const stepLabel = steps[step.index]?.label;
  const due = order?.dueDate || r.deadline,
    what = order?.summary || r.summary || r.serviceTitle || r.divisionLabel;
  // Everything the payment sheet needs. `start`: what is usually paid before work begins.
  const pay =
    order && can.pay && !step.stopped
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
  const answers = Object.entries(r.answers || {}).filter(([, v]) => v);
  const delivery = order?.delivery || {};
  const details = (
    <Lines
      rows={[
        ["Customer", [r.contact.name, r.contact.organisation].filter(Boolean).join(", ")],
        r.contact.phone && [
          "Phone",
          <a key="p" href={`tel:${r.contact.phone}`}>
            {r.contact.phone}
          </a>,
        ],
        r.contact.email && [
          "Email",
          <a key="e" href={`mailto:${r.contact.email}`} className="break-all">
            {r.contact.email}
          </a>,
        ],
        r.city && ["City", r.city],
        r.artworkStatus && ["Artwork", ARTWORK_STATUS[r.artworkStatus]],
        due && ["Needed by", shortDay(due)],
        [
          "How they get it",
          (delivery.method || r.delivery) === "collection"
            ? "They collect it"
            : ["We deliver it", delivery.address].filter(Boolean).join(", "),
        ],
        ["Front desk", r.assignedName || "Nobody yet"],
        order && ["Production", order.productionAssigned ? order.assignedName : "Nobody yet"],
      ].filter(Boolean)}
    />
  );
  // Their own words, shown in full until the job is priced.
  const asked = answers.length > 0 && (
    <dl className="space-y-3">
      {answers.map(([k, v]) => (
        <div key={k}>
          {answers.length > 1 && <dt className="text-[13px] text-muted">{label(k)}</dt>}
          <dd className="whitespace-pre-wrap leading-normal">{v}</dd>
        </div>
      ))}
    </dl>
  );
  const fileRow = (f) => (
    <Item
      key={f.id}
      file={f.status === "clean" ? `/api/files/${f.id}` : null}
      icon={f.kind === "proof" ? "image" : "file"}
      tone={["infected", "rejected"].includes(f.status) ? "danger" : ""}
      title={f.name}
      sub={[
        f.kind === "proof" ? "Proof" : f.source === "customer" ? "From the customer" : "From staff",
        f.status === "clean" ? "safe to open" : f.status === "pending" ? "still being checked" : "blocked, not safe",
      ].join(", ")}
    />
  );

  const filesBody = (
    <div className="space-y-4">
      {files.length ? <Items label="Files">{files.map(fileRow)}</Items> : <p className="text-muted">No files yet.</p>}
      {can.chat && (
        <div className={`soft-fields ${card}`}>
          <StaffUpload requestId={id} />
        </div>
      )}
    </div>
  );
  const chatBody = (
    <div className="space-y-5">
      {messages.length ? (
        <ul className="space-y-4">
          {messages.map((m) => (
            <li
              key={m.id}
              className={m.visibility === "internal" ? "rounded-2xl bg-warning-bg p-3 text-warning-fg" : ""}
            >
              <p className={`text-[13px] ${m.visibility === "internal" ? "" : "text-muted"}`}>
                {m.authorName}, {fmtWhen(m.at)}
                {m.visibility === "internal" ? ", team note" : ""}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap leading-normal">{m.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">No messages yet.</p>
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

  const historyBody = (
    <ol className="space-y-4">
      {history.map((h, i) => (
        <li key={i}>
          <p className="leading-normal">{[h.label && `Moved to ${h.label}.`, h.note].filter(Boolean).join(" ")}</p>
          <p className="mt-0.5 text-[13px] text-muted">
            {h.by}, {fmtWhen(h.at)}
          </p>
        </li>
      ))}
    </ol>
  );

  // Rare cases only: reassign, drop a request, put a job on hold or cancel it, change the delivery details.
  const moreBody = (
    <div className="space-y-4">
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

  const lastMessage = [...messages].reverse().find((m) => m.visibility !== "internal"),
    lastReply = [...messages].reverse().find((m) => m.from === "customer");
  const proofs = page.proofs,
    proof = proofs[proofs.length - 1],
    sentAt = (order?.history || []).filter((h) => h.to === "proof_sent").pop()?.at;
  const artwork = files.length - proofs.length;
  const pays = op?.pays || [];
  const how = (p) => METHOD_LABEL[p.method]?.[1] || (p.method === "paystack" ? "Paystack" : p.method);
  const rows = [
    {
      id: "messages",
      icon: "mail",
      title: "Messages",
      sub: lastMessage ? `“${lastMessage.body.slice(0, 80)}”` : "None yet",
      body: chatBody,
    },
    {
      id: "files",
      icon: "file",
      title: "Files",
      sub:
        [artwork > 0 && count(artwork, "file", "files"), proofs.length > 0 && count(proofs.length, "proof", "proofs")]
          .filter(Boolean)
          .join(" and ") || "None yet",
      canvas: true,
      body: filesBody,
    },
    {
      id: "details",
      icon: "user",
      title: "Customer and delivery",
      sub: r.contact.phone,
      body: (
        <div className="space-y-6">
          {asked}
          {details}
        </div>
      ),
    },
    moneyTab && {
      id: "bills",
      icon: "receipt",
      title: "Bills and receipts",
      sub: count(op.invoices.length, "bill", "bills"),
      canvas: true,
      body: moneyTab,
    },
    {
      id: "history",
      icon: "clock",
      title: "Everything that happened",
      sub: count(history.length, "entry", "entries"),
      body: historyBody,
    },
    (can.assign || op?.canWrite) && {
      id: "change",
      icon: "cog",
      title: "Change or stop this job",
      sub: "Due date, delivery, hold or cancel",
      canvas: true,
      body: moreBody,
    },
  ].filter(Boolean);

  const phoneOnly = "!border-card !bg-card lg:!hidden";
  return (
    <div>
      <PageHead
        title={r.contact.name}
        sub={
          order ? `Job ${order.ref || r.ref}` : `${r.assisted ? "Written down" : "Sent online"} ${fmtWhen(r.createdMs)}`
        }
        back="/admin/jobs"
        action={
          <>
            {r.contact.phone && (
              <>
                <Button size="sm" variant="outline" icon="phone" href={`tel:${r.contact.phone}`} className={phoneOnly}>
                  Call {r.contact.name}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon="whatsapp"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={waLink(
                    r.contact.phone,
                    `Hello ${r.contact.name.split(" ")[0]}, this is Zulhaco about ${r.ref}.`
                  )}
                  className={phoneOnly}
                >
                  WhatsApp {r.contact.name}
                </Button>
              </>
            )}
            {order && (
              <Button
                size="sm"
                variant="outline"
                icon="printer"
                href={`/admin/orders/${order.id}/label`}
                className="!border-card !bg-card"
              >
                Label
              </Button>
            )}
            {pay && <PayButton job={pay} size="sm" className="hidden lg:inline-flex" />}
          </>
        }
      />
      <div className="space-y-3">
        <div className={card}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-muted lg:text-[15px] lg:font-medium lg:text-fg">
              {what}
              {due ? `. ${order ? "Due" : "Needed by"} ${shortDay(due)}` : ""}
            </p>
            {(step.stopped || step.held) && (
              <Badge tone={step.stopped ? "danger" : "warning"} dot>
                {step.stopped ? (order ? "Cancelled" : REQUEST_STATUS[r.status]) : "On hold"}
              </Badge>
            )}
          </div>
          <StepTracker steps={steps.map((s) => s.label)} current={step.index} className="-mx-2" />
          <p className="sr-only">Now on {stepLabel}</p>
        </div>

        <div
          className={
            order
              ? "space-y-3 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0"
              : "space-y-3"
          }
        >
          <div className="min-w-0 space-y-3">
            {!order && (asked || files.length > 0) && (
              <div className={card}>
                <h3 className="!text-[15px]">What they asked for</h3>
                {asked && <div className="mt-2">{asked}</div>}
                {files.length > 0 && <ul className="-mx-3 -mb-2 mt-1.5">{files.map(fileRow)}</ul>}
              </div>
            )}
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
                client={r.contact.name.split(" ")[0]}
                proof={{
                  count: proofs.length,
                  file: proof?.status === "clean" ? proof.id : null,
                  picture: proof?.status === "clean" && /\.(png|jpe?g|webp|gif|avif)$/i.test(proof.name),
                  sent: sentAt ? fmtWhen(sentAt) : "",
                  reply: lastReply ? { when: fmtWhen(lastReply.at), text: lastReply.body } : null,
                }}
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
          </div>
          <div className="min-w-0 space-y-3">
            {order && (
              <div className={card}>
                <Lines
                  rows={[
                    ["Total", naira(order.total)],
                    ["Paid", naira(order.paid)],
                    ["Still owed", owed > 0 ? naira(owed) : "Nothing", true],
                  ]}
                />
                {pay && <PayButton job={pay} start={q.pay === "1"} block className="mt-3.5 lg:hidden" />}
              </div>
            )}
            <JobRows
              rows={rows}
              before={pays.map((p) => (
                <Item
                  key={p.id}
                  icon="arrow-in"
                  title={`${naira(p.amount)} received`}
                  sub={[how(p), fmtWhen(p.at), p.recordedBy && `taken by ${p.recordedBy}`].filter(Boolean).join(", ")}
                />
              ))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
