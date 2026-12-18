"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Tabs } from "@/components/ui/nav";
import { Badge, Button, EmptyState, Icon } from "@/components/ui/core";
import { useToast, useDialogs } from "@/components/ui/feedback";

const money = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });

function Row({ world, children, href }) {
  const inner = (
    <div data-world={world} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-5">
      {children}
    </div>
  );
  return (
    <li className="border-b border-line last:border-0">
      {href ? (
        <Link href={href} className="block text-fg no-underline hover:bg-panel/40">
          {inner}
        </Link>
      ) : (
        inner
      )}
    </li>
  );
}
const Dot = () => <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary sm:mt-0" aria-hidden="true" />;

/** Customer dashboard: what needs you, then requests, quotes, orders and invoices. */
export default function AccountDashboard({ requests, quotes, orders, invoices }) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const [busy, setBusy] = useState(null);
  const todo = [
    ...quotes.filter((q) => q.open).map((q) => ({ kind: "quote", ...q })),
    ...orders.filter((o) => o.proof).map((o) => ({ kind: "proof", ...o })),
    ...invoices.filter((i) => i.outstanding > 0).map((i) => ({ kind: "invoice", ...i })),
  ];
  const [tab, setTab] = useState(todo.length ? "todo" : "requests");
  const tabs = [
    { id: "todo", label: "Needs you", badge: todo.length || null },
    { id: "requests", label: "Requests" },
    { id: "quotes", label: "Quotes" },
    { id: "orders", label: "Orders" },
    { id: "invoices", label: "Invoices" },
  ];

  async function act(ref, action, extra, ok) {
    setBusy(`${ref}:${action}`);
    try {
      await post("/api/public/action", { ref, action, ...extra });
      toast.success(ok);
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(null);
  }
  const answer = (q) => (
    <div className="flex flex-wrap gap-2 sm:ml-auto">
      <Button
        size="sm"
        icon="check"
        loading={busy === `${q.ref}:accept_quote`}
        onClick={async () =>
          (await dialogs.confirm({
            title: `Accept quote for ${money(q.total)}?`,
            message: "Accepting places your order. We will confirm the details and next steps with you.",
            confirmLabel: "Accept and place order",
          })) && act(q.ref, "accept_quote", { quoteId: q.id }, "Quote accepted. Your order is being set up.")
        }
      >
        Accept
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!!busy}
        onClick={async () =>
          (await dialogs.confirm({
            title: "Decline this quote?",
            message: "You can still message us or ask for an updated quote.",
            confirmLabel: "Decline",
            danger: true,
          })) && act(q.ref, "reject_quote", { quoteId: q.id }, "Quote declined.")
        }
      >
        Decline
      </Button>
      <Button size="sm" variant="ghost" href={`/quote/${q.ref}`}>
        View
      </Button>
    </div>
  );

  return (
    <div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-4" />
      {tab === "todo" &&
        (todo.length ? (
          <ul>
            {todo.map((t) => (
              <Row key={`${t.kind}-${t.id}`} world={t.division}>
                <Dot />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {t.kind === "quote"
                      ? `Quote ready: ${t.ref}`
                      : t.kind === "proof"
                        ? `Proof to approve: ${t.ref}`
                        : `Invoice to pay: ${t.number}`}
                  </p>
                  <p className="text-sm text-muted">
                    {t.kind === "quote"
                      ? `${money(t.total)} · version ${t.version}${t.validUntil ? ` · valid until ${t.validUntil}` : ""}`
                      : t.kind === "proof"
                        ? "Check the proof, then approve it or ask for changes."
                        : `${money(t.outstanding)} due${t.due ? ` by ${t.due}` : ""}`}
                  </p>
                </div>
                {t.kind === "quote" ? (
                  answer(t)
                ) : t.kind === "proof" ? (
                  <Button size="sm" href={`/track/${t.ref}`} icon="arrow" className="sm:ml-auto">
                    Review proof
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    href={`/invoice/${encodeURIComponent(t.number)}/pay`}
                    icon="arrow"
                    className="sm:ml-auto"
                  >
                    Pay {money(t.outstanding)}
                  </Button>
                )}
              </Row>
            ))}
          </ul>
        ) : (
          <EmptyState icon="success" title="Nothing needs you right now">
            New quotes, proofs and invoices will appear here.
          </EmptyState>
        ))}

      {tab === "requests" &&
        (requests.length ? (
          <ul>
            {requests.map((r) => (
              <Row key={r.id} world={r.division}>
                <Dot />
                <Link href={`/track/${r.ref}`} className="min-w-0 flex-1 text-fg no-underline hover:underline">
                  <p className="font-semibold">{r.ref}</p>
                  <p className="truncate text-sm text-muted">
                    {r.divisionLabel}
                    {r.serviceTitle ? ` · ${r.serviceTitle}` : ""} · {r.date}
                  </p>
                </Link>
                <div className="flex items-center gap-3">
                  <Badge tone={r.tone} dot>
                    {r.status}
                  </Badge>
                  {r.state === "done" && (
                    <Link
                      href={`/request-quote?reorder=${r.ref}`}
                      className="text-sm font-medium text-link no-underline hover:underline"
                    >
                      Order again
                    </Link>
                  )}
                </div>
              </Row>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="list"
            title="No requests yet"
            action={
              <Button href="/request-quote" icon="plus">
                Request a quote
              </Button>
            }
          >
            Requests you send appear here with their progress.
          </EmptyState>
        ))}

      {tab === "quotes" &&
        (quotes.length ? (
          <ul>
            {quotes.map((q) => (
              <Row key={q.id} world={q.division}>
                <Dot />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {q.ref} <span className="font-normal text-muted">· version {q.version}</span>
                  </p>
                  <p className="text-sm text-muted">
                    <span className="num">{money(q.total)}</span> · {q.items} item{q.items === 1 ? "" : "s"}
                  </p>
                </div>
                {q.open ? (
                  answer(q)
                ) : (
                  <div className="flex items-center gap-3 sm:ml-auto">
                    <Badge tone={q.tone} dot>
                      {q.status}
                    </Badge>
                    <Button size="sm" variant="ghost" href={`/quote/${q.ref}`}>
                      View
                    </Button>
                  </div>
                )}
              </Row>
            ))}
          </ul>
        ) : (
          <EmptyState icon="quote" title="No quotes yet">
            When we send you a quote, you can accept it here.
          </EmptyState>
        ))}

      {tab === "orders" &&
        (orders.length ? (
          <ul>
            {orders.map((o) => (
              <Row key={o.id} world={o.division} href={`/track/${o.ref}`}>
                <Dot />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{o.ref}</p>
                  <p className="text-sm text-muted">
                    {o.divisionLabel} · <span className="num">{money(o.paid)}</span> paid of{" "}
                    <span className="num">{money(o.total)}</span>
                    {o.due ? ` · due ${o.due}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={o.tone} dot>
                    {o.status}
                  </Badge>
                  <Icon name="right" size={16} className="text-muted" />
                </div>
              </Row>
            ))}
          </ul>
        ) : (
          <EmptyState icon="box" title="No orders yet">
            Accepting a quote places an order. Its progress shows here.
          </EmptyState>
        ))}

      {tab === "invoices" &&
        (invoices.length ? (
          <ul>
            {invoices.map((i) => (
              <Row key={i.id} world={i.division}>
                <Dot />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {i.number} <span className="font-normal text-muted">· {i.ref}</span>
                  </p>
                  <p className="text-sm text-muted">
                    <span className="num">{money(i.total)}</span> · issued {i.date}
                    {i.outstanding > 0 ? (
                      <>
                        {" "}
                        · <span className="num font-medium text-fg">{money(i.outstanding)}</span> due
                      </>
                    ) : (
                      ""
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                  <Badge tone={i.tone} dot>
                    {i.status}
                  </Badge>
                  {i.outstanding > 0 && (
                    <Button size="sm" href={`/invoice/${encodeURIComponent(i.number)}/pay`}>
                      Pay
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" href={`/invoice/${encodeURIComponent(i.number)}`}>
                    View
                  </Button>
                </div>
              </Row>
            ))}
          </ul>
        ) : (
          <EmptyState icon="receipt" title="No invoices yet">
            Invoices for your orders appear here, and you can pay them online.
          </EmptyState>
        ))}
    </div>
  );
}
