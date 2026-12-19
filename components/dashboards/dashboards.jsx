import Link from "next/link";
import site from "@/lib/site.json";
import { Badge } from "@/components/ui/core";
import { Panel, Stat, Bars, BarList, Grid, Row } from "./widgets";
import { Icon } from "@/components/ui/core";
import { REQUEST_STATUS, ORDER_STATUS, ORDER_FLOW } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { fmtDate, naira } from "@/lib/format";
import { businessMinutesBetween } from "@/lib/hours.js";
import { daysUntil } from "@/lib/core/reminders.js";
import { describeActivity } from "@/lib/core/activity-text.js";
import {
  byDay,
  countBy,
  sum,
  topN,
  funnel,
  receivables,
  overdueOrders,
  revenueByDivision,
  slaStats,
  isActiveOrder,
  todayISO,
  DAY,
} from "@/lib/core/metrics.js";

const DIV = Object.fromEntries([
  ...site.divisions.map((d) => [d.slug, d.name.replace("Zulhaco ", "")]),
  ["group", "General"],
]);
const open = (r) => !["converted", "lost", "closed"].includes(r.status);
const need = (q, limit) => (q.total > limit ? 2 : 1);
const pendingQuotes = (quotes) => quotes.filter((q) => q.status === "pending_approval");
const OrderLink = ({ o }) => (
  <Link href={`/admin/orders/${o.id}`} className="underline">
    {o.ref}
  </Link>
);
const ReqLink = ({ r }) => (
  <Link href={`/admin/requests/${r.id}`} className="underline">
    {r.ref}
  </Link>
);

function ApprovalList({ quotes, limit }) {
  const p = pendingQuotes(quotes);
  return (
    <Panel title="Quotes awaiting approval">
      {p.length ? (
        p.slice(0, 8).map((q) => (
          <Row key={q.id}>
            <span>
              <Link href={`/admin/requests/${q.requestId}`} className="underline">
                {q.ref}
              </Link>
              <span className="ml-2 text-muted">{DIV[q.division]}</span>
            </span>
            <span className="text-right">
              {naira(q.total)}
              <span className="block text-xs text-muted">
                {(q.approvals || []).length} of {need(q, limit)} approvals
              </span>
            </span>
          </Row>
        ))
      ) : (
        <p className="text-sm text-muted">Nothing waiting.</p>
      )}
    </Panel>
  );
}
function OverdueList({ orders }) {
  const o = overdueOrders(orders);
  return (
    <Panel title="Overdue orders">
      {o.length ? (
        o.slice(0, 8).map((x) => (
          <Row key={x.id}>
            <span>
              <OrderLink o={x} />
              <span className="ml-2 text-muted">{DIV[x.division]}</span>
            </span>
            <span className="text-danger-fg">due {x.dueDate}</span>
          </Row>
        ))
      ) : (
        <p className="text-sm text-muted">No overdue orders.</p>
      )}
    </Panel>
  );
}
function Funnel({ requests, quotes }) {
  const f = funnel(requests, quotes);
  return (
    <Panel
      title="From request to order"
      action={f.rate !== null && <Badge tone="info">{f.rate}% quotes accepted</Badge>}
    >
      <BarList
        rows={[
          { label: "Requests", value: f.requests },
          { label: "Quoted", value: f.quoted },
          { label: "Accepted", value: f.accepted },
          { label: "Converted to orders", value: f.converted },
        ]}
      />
    </Panel>
  );
}

/** The one hero card on Today: what is late or waiting on a decision, each linking to the list. */
function NeedsAttention({ items }) {
  const live = items.filter((i) => i.n > 0);
  return (
    <section className="rounded-hero bg-band p-5 text-on-band shadow-md sm:p-6">
      <p className="flex items-center gap-2 text-sm text-on-band/75">
        <Icon name="bell" size={16} />
        Needs attention
      </p>
      {live.length ? (
        <ul className="mt-3 divide-y divide-on-band/15">
          {live.map((i) => (
            <li key={i.label}>
              <Link
                href={i.href}
                className="flex min-h-[48px] items-center justify-between gap-3 py-2 text-on-band no-underline"
              >
                <span>{i.label}</span>
                <span className="flex items-center gap-2 text-lg font-semibold tabular-nums">
                  {i.n}
                  <Icon name="right" size={16} className="opacity-70" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xl font-semibold">Nothing is late. Good work.</p>
      )}
    </section>
  );
}

export function GroupDash({ data, menu, figures }) {
  const { settings: s, requests, orders, quotes, payments, orderDivision, donations } = data,
    may = data.may || {},
    now = Date.now();
  const sla = slaStats(requests, s.schedule, s.responseTargetMinutes, now);
  const rev = revenueByDivision(payments, orderDivision, now - 30 * DAY),
    revTotal = sum(Object.values(rev));
  const openByDiv = countBy(requests.filter(open), (r) => r.division);
  const donated = sum(
    donations.filter((d) => d.status === "success" && (d.createdAt || 0) > now - 30 * DAY),
    (d) => d.amount
  );
  return (
    <div className="space-y-4">
      <NeedsAttention
        items={[
          { label: "Requests past the response target", n: sla.overdue, href: "/admin/requests?status=new" },
          { label: "Quotes awaiting approval", n: pendingQuotes(quotes).length, href: "/admin/requests" },
          ...(may.orders ? [{ label: "Overdue orders", n: overdueOrders(orders).length, href: "/admin/orders" }] : []),
        ]}
      />
      <Grid arrange={figures} cols="grid-cols-2 xl:grid-cols-4">
        <Stat
          label="New requests"
          value={requests.filter((r) => r.status === "new").length}
          icon="list"
          href="/admin/requests?status=new"
        />
        <Stat
          label="Overdue (no response)"
          value={sla.overdue}
          tone={sla.overdue ? "danger" : ""}
          icon="clock"
          hint={`Target ${s.responseTargetMinutes} working minutes`}
        />
        {may.orders && (
          <Stat label="Active orders" value={orders.filter(isActiveOrder).length} icon="box" href="/admin/orders" />
        )}
        <Stat
          label="Awaiting approval"
          value={pendingQuotes(quotes).length}
          tone={pendingQuotes(quotes).length ? "warning" : ""}
          icon="quote"
        />
        {data.unpaidInvoices !== null && data.unpaidInvoices !== undefined ? (
          <Stat
            label="Unpaid invoices"
            value={data.unpaidInvoices}
            format="naira"
            icon="wallet"
            hint="From the ledger"
            href={may.invoices ? "/admin/finance/invoices" : undefined}
          />
        ) : (
          may.orders && <Stat label="Owed on active orders" value={receivables(orders)} format="naira" icon="wallet" />
        )}
        {may.payments && (
          <Stat
            label="Cash received, last 30 days"
            value={revTotal}
            format="naira"
            icon="chart"
            hint={may.finance ? "Payments recorded; invoiced income is on Finance" : "Payments recorded"}
            href={may.finance ? "/admin/finance" : undefined}
          />
        )}
        <Stat
          label="Avg first response"
          value={sla.avgFirstResponse === null ? "–" : `${sla.avgFirstResponse} min`}
          icon="clock"
        />
        {may.donations && <Stat label="Donations, last 30 days" value={donated} format="naira" icon="heart" />}
      </Grid>
      {menu}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="New requests, last 14 days">
          <Bars data={byDay(requests, (r) => r.createdMs)} />
        </Panel>
        <Panel title="Open requests by division">
          <BarList rows={Object.entries(openByDiv).map(([k, v]) => ({ label: DIV[k] || k, value: v }))} />
        </Panel>
        {may.payments && (
          <Panel title="Cash received by division (30 days)">
            <BarList
              rows={Object.entries(rev).map(([k, v]) => ({ label: DIV[k] || k, value: v }))}
              format={naira}
              empty="No payments recorded."
            />
          </Panel>
        )}
        <Funnel requests={requests} quotes={quotes} />
        <ApprovalList quotes={quotes} limit={Number(s.quoteTier1Limit)} />
        {may.orders && <OverdueList orders={orders} />}
        {(data.filings || []).length > 0 && (
          <Panel
            title="Upcoming deadlines"
            action={
              <Link href="/admin/governance" className="text-sm underline">
                Open
              </Link>
            }
          >
            {data.filings
              .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
              .slice(0, 6)
              .map((f) => {
                const d = daysUntil(f.dueDate, todayISO());
                return (
                  <Row key={f.id}>
                    <span className="truncate">{f.title}</span>
                    <span className={d < 0 ? "text-danger-fg" : d <= 7 ? "text-warning-fg" : "text-muted"}>
                      {d < 0 ? `${-d}d overdue` : d === 0 ? "today" : `in ${d}d`}
                    </span>
                  </Row>
                );
              })}
          </Panel>
        )}
      </div>
    </div>
  );
}

export function FinanceDash({ data, menu, figures }) {
  const { orders, payments, orderDivision, donations, quotes, settings: s } = data,
    now = Date.now();
  const rev30 = sum(
    payments.filter((p) => (p.at || 0) > now - 30 * DAY),
    (p) => p.amount
  );
  const active = orders.filter((o) => isActiveOrder(o) && o.total - o.paid > 0);
  const age = (o) => (now - (o.createdAt || now)) / DAY;
  const buckets = [
    ["0–30 days", (a) => a <= 30],
    ["31–60 days", (a) => a > 30 && a <= 60],
    ["Over 60 days", (a) => a > 60],
  ].map(([label, f]) => ({
    label,
    value: sum(
      active.filter((o) => f(age(o))),
      (o) => o.total - o.paid
    ),
  }));
  const owedByDiv = countBy(active, (o) => o.division),
    owedAmt = {};
  active.forEach((o) => {
    owedAmt[o.division] = (owedAmt[o.division] || 0) + (o.total - o.paid);
  });
  const donated = donations.filter((d) => d.status === "success");
  return (
    <div className="space-y-4">
      <Grid arrange={figures}>
        <Stat
          label={data.unpaidInvoices != null ? "Unpaid invoices" : "Owed on active orders"}
          value={data.unpaidInvoices ?? receivables(orders)}
          format="naira"
          icon="wallet"
          hint={data.unpaidInvoices != null ? "From the ledger" : undefined}
        />
        <Stat label="Cash received, last 30 days" value={rev30} format="naira" icon="chart" />
        <Stat
          label="Awaiting approval"
          value={pendingQuotes(quotes).length}
          icon="quote"
          tone={pendingQuotes(quotes).length ? "warning" : ""}
        />
        <Stat
          label="Donations confirmed"
          value={sum(donated, (d) => d.amount)}
          format="naira"
          icon="heart"
          hint={`${donated.length} gifts (latest 300)`}
        />
      </Grid>
      {menu}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Receivables ageing">
          <BarList rows={buckets} format={naira} />
        </Panel>
        <Panel title="Owed by division">
          <BarList
            rows={Object.entries(owedAmt).map(([k, v]) => ({ label: DIV[k] || k, value: v }))}
            format={naira}
            empty="Nothing owed."
          />
        </Panel>
        <ApprovalList quotes={quotes} limit={Number(s.quoteTier1Limit)} />
        <Panel title="Latest payments" className="lg:col-span-3">
          {payments.length ? (
            payments.slice(0, 8).map((p) => (
              <Row key={p.id}>
                <span>
                  {p.ref}
                  <span className="ml-2 text-muted">
                    {DIV[orderDivision[p.orderId]] || ""} · {p.method}
                  </span>
                </span>
                <span>
                  {naira(p.amount)}
                  <span className="ml-3 text-xs text-muted">{fmtDate(p.at)}</span>
                </span>
              </Row>
            ))
          ) : (
            <p className="text-sm text-muted">No payments recorded yet.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

const STAGE_GROUPS = {
  prints: [
    ["Design and proofing", ["awaiting_specs", "proof_sent", "proof_approved"]],
    ["In production", ["in_production"]],
    ["Finishing", ["quality_check", "ready"]],
  ],
};

export function DivisionDash({ data, menu, figures, slug }) {
  const s = data.settings,
    may = data.may || {};
  const reqs = data.requests.filter((r) => r.division === slug),
    orders = data.orders.filter((o) => o.division === slug),
    quotes = data.quotes.filter((q) => q.division === slug);
  const sla = slaStats(reqs, s.schedule, s.responseTargetMinutes),
    today = todayISO(),
    week = todayISO(Date.now() + 7 * DAY);
  const dueSoon = orders
    .filter((o) => isActiveOrder(o) && o.dueDate && o.dueDate >= today && o.dueDate <= week)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const stages = (ORDER_FLOW[slug] || ORDER_FLOW.core)
    .map((st) => ({ label: ORDER_STATUS[st], value: orders.filter((o) => o.status === st).length }))
    .filter((x) => x.value);
  const by = (st) => orders.filter((o) => o.status === st);
  const topServices = topN(
    countBy(
      reqs.filter((r) => r.serviceTitle),
      (r) => r.serviceTitle
    ),
    5
  ).map(([label, value]) => ({ label, value }));
  const list = (items, empty, render) =>
    items.length ? items.slice(0, 6).map(render) : <p className="text-sm text-muted">{empty}</p>;
  const orderRow = (o) => (
    <Row key={o.id}>
      <span>
        <OrderLink o={o} />
        <span className="ml-2 text-muted">{o.customer?.name}</span>
      </span>
      <span className="text-muted">{o.dueDate || ""}</span>
    </Row>
  );
  return (
    <div data-world={slug} className="space-y-4">
      <Grid arrange={figures}>
        <Stat
          label="New requests"
          value={reqs.filter((r) => r.status === "new").length}
          icon="list"
          href={`/admin/requests?status=new&division=${slug}`}
        />
        <Stat
          label="Overdue (no response)"
          value={sla.overdue}
          tone={sla.overdue ? "danger" : ""}
          icon="clock"
          hint={sla.avgFirstResponse === null ? undefined : `Average response ${sla.avgFirstResponse} min`}
        />
        {may.orders && (
          <Stat
            label="Active orders"
            value={orders.filter(isActiveOrder).length}
            icon="box"
            href={`/admin/orders?division=${slug}`}
          />
        )}
        {may.orders && (
          <Stat label="Due in 7 days" value={dueSoon.length} icon="calendar" tone={dueSoon.length ? "warning" : ""} />
        )}
      </Grid>
      {menu}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="New requests, last 14 days">
          <Bars data={byDay(reqs, (r) => r.createdMs)} />
        </Panel>
        {may.orders && (
          <Panel title="Orders by stage">
            <BarList rows={stages} empty="No active orders." />
          </Panel>
        )}
        <Funnel requests={reqs} quotes={quotes} />
        <ApprovalList quotes={quotes} limit={Number(s.quoteTier1Limit)} />
        {may.orders && <Panel title="Due this week">{list(dueSoon, "Nothing due this week.", orderRow)}</Panel>}
        {slug === "prints" && (
          <>
            <Panel title="Artwork waiting">
              {list(
                reqs.filter(
                  (r) => ["changes_needed", "layout_help", "full_design"].includes(r.artworkStatus) && open(r)
                ),
                "No artwork requests waiting.",
                (r) => (
                  <Row key={r.id}>
                    <ReqLink r={r} />
                    <span className="text-muted">{r.artworkStatus.replace(/_/g, " ")}</span>
                  </Row>
                )
              )}
            </Panel>
            {may.orders && (
              <Panel title="Production stages">
                <BarList
                  rows={STAGE_GROUPS.prints.map(([label, sts]) => ({
                    label,
                    value: orders.filter((o) => sts.includes(o.status)).length,
                  }))}
                />
              </Panel>
            )}
          </>
        )}
        {slug === "multimedia" && may.orders && (
          <>
            <Panel title="Shoot calendar">
              {list(
                by("shoot_scheduled").sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))),
                "No shoots scheduled.",
                orderRow
              )}
            </Panel>
            <Panel title="Editing queue">{list(by("editing"), "Nothing in editing.", orderRow)}</Panel>
            <Panel title="With the client for review">
              {list(by("client_review"), "Nothing awaiting review.", orderRow)}
            </Panel>
          </>
        )}
        {slug === "apparel" && may.orders && (
          <>
            <Panel title="Production queue">{list(by("in_production"), "Nothing in production.", orderRow)}</Panel>
            <Panel title="Sizes still to confirm">
              {list(by("awaiting_specs"), "No orders waiting on sizes.", orderRow)}
            </Panel>
            <Panel title="Ready for pickup or delivery">{list(by("ready"), "Nothing ready.", orderRow)}</Panel>
          </>
        )}
        {slug === "aid" && (
          <>
            {may.donations && (
              <Panel title="Donations">
                {(() => {
                  const ok = data.donations.filter((d) => d.status === "success");
                  return ok.length ? (
                    <>
                      <p className="mb-3 text-2xl">{naira(sum(ok, (d) => d.amount))}</p>
                      {ok.slice(0, 5).map((d) => (
                        <Row key={d.id}>
                          <span>{d.anonymous ? "Anonymous" : d.name || d.email}</span>
                          <span>{naira(d.amount)}</span>
                        </Row>
                      ))}
                    </>
                  ) : (
                    <p className="text-sm text-muted">No confirmed donations yet.</p>
                  );
                })()}
              </Panel>
            )}
            <Panel title="Partnership and volunteer leads">
              {list(
                reqs.filter((r) => ["new", "contacted"].includes(r.status)),
                "No open leads.",
                (r) => (
                  <Row key={r.id}>
                    <ReqLink r={r} />
                    <span className="text-muted">{r.answers?.type || ""}</span>
                  </Row>
                )
              )}
            </Panel>
          </>
        )}
        <Panel title="Most requested services">
          <BarList rows={topServices} empty="No data yet." />
        </Panel>
      </div>
    </div>
  );
}

export function QueueDash({ data, menu, figures, staff }) {
  const s = data.settings,
    mine = data.requests.filter((r) => r.assignedTo === staff.uid && open(r)),
    unassigned = data.requests.filter((r) => r.status === "new" && !r.assignedTo);
  const wait = (r) => Math.round(businessMinutesBetween(r.createdMs, Date.now(), s.schedule));
  const row = (r) => (
    <Row key={r.id}>
      <span>
        <ReqLink r={r} />
        <span className="ml-2 text-muted">
          {r.contact?.name} · {DIV[r.division]}
        </span>
      </span>
      {r.status === "new" && !r.firstResponseAt ? (
        <Badge
          tone={wait(r) >= s.responseTargetMinutes ? "danger" : wait(r) >= s.warnAfterMinutes ? "warning" : "success"}
        >
          {wait(r)} min
        </Badge>
      ) : (
        <Badge tone={statusTone("request", r.status)}>{REQUEST_STATUS[r.status]}</Badge>
      )}
    </Row>
  );
  return (
    <div className="space-y-4">
      <Grid arrange={figures} cols="grid-cols-2 sm:grid-cols-3">
        <Stat
          label="Unassigned new requests"
          value={unassigned.length}
          tone={unassigned.length ? "warning" : ""}
          icon="list"
        />
        <Stat label="Assigned to me" value={mine.length} icon="user" />
        <Stat
          label="Overdue"
          value={
            [...mine, ...unassigned].filter(
              (r) => r.status === "new" && !r.firstResponseAt && wait(r) >= s.responseTargetMinutes
            ).length
          }
          tone="danger"
          icon="clock"
        />
      </Grid>
      {menu}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Unassigned, newest first">
          {unassigned.length ? unassigned.slice(0, 10).map(row) : <p className="text-sm text-muted">All caught up.</p>}
        </Panel>
        <Panel title="Assigned to me">
          {mine.length ? mine.slice(0, 10).map(row) : <p className="text-sm text-muted">Nothing assigned to you.</p>}
        </Panel>
      </div>
    </div>
  );
}

export function MyWorkDash({ data, menu, figures, staff }) {
  const reqs = data.requests.filter((r) => r.assignedTo === staff.uid && open(r)),
    orders = data.orders.filter((o) => o.assignedTo === staff.uid && isActiveOrder(o));
  return (
    <div className="space-y-4">
      <Grid arrange={figures} cols="grid-cols-2 sm:grid-cols-3">
        <Stat label="Requests assigned to me" value={reqs.length} icon="list" />
        <Stat label="Orders assigned to me" value={orders.length} icon="box" />
        <Stat
          label="Open tasks"
          value={(data.myTasks || []).filter((t) => t.status !== "done").length}
          icon="task"
          href="/admin/tasks"
        />
      </Grid>
      {menu}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="My requests">
          {reqs.length ? (
            reqs.slice(0, 10).map((r) => (
              <Row key={r.id}>
                <span>
                  <ReqLink r={r} />
                  <span className="ml-2 text-muted">{r.contact?.name}</span>
                </span>
                <Badge tone={statusTone("request", r.status)}>{REQUEST_STATUS[r.status]}</Badge>
              </Row>
            ))
          ) : (
            <p className="text-sm text-muted">Nothing assigned to you.</p>
          )}
        </Panel>
        <Panel title="My orders">
          {orders.length ? (
            orders.slice(0, 10).map((o) => (
              <Row key={o.id}>
                <span>
                  <OrderLink o={o} />
                  <span className="ml-2 text-muted">{o.dueDate ? `due ${o.dueDate}` : ""}</span>
                </span>
                <Badge tone={statusTone("order", o.status)}>{ORDER_STATUS[o.status]}</Badge>
              </Row>
            ))
          ) : (
            <p className="text-sm text-muted">No orders assigned to you.</p>
          )}
        </Panel>
      </div>
      {(data.myTasks || []).length > 0 && (
        <Panel
          title="My tasks"
          action={
            <Link href="/admin/tasks" className="text-sm underline">
              Open tasks
            </Link>
          }
        >
          {data.myTasks
            .filter((t) => t.status !== "done")
            .slice(0, 8)
            .map((t) => (
              <Row key={t.id}>
                <span className="truncate">{t.title}</span>
                <span className={t.dueDate && t.dueDate < todayISO() ? "text-danger-fg" : "text-muted"}>
                  {t.dueDate || ""}
                </span>
              </Row>
            ))}
        </Panel>
      )}
    </div>
  );
}

export function SystemDash({ data, menu, figures }) {
  const sys = data.sys || { health: {}, pendingFiles: 0, notifications: [], activity: [] },
    now = Date.now();
  const age = (ms) => (ms ? `${Math.round((now - ms) / 60000)} min ago` : "never");
  const failed = sys.notifications.filter((n) => String(n.status).startsWith("failed"));
  const jobs = [
    ["Response-time reminders", sys.health.sla?.at],
    ["Virus-scan retries", sys.health.scan?.at],
  ];
  const stale = (ms) => !ms || now - ms > 20 * 60000;
  return (
    <div className="space-y-4">
      <Grid arrange={figures}>
        {jobs.map(([l, at]) => (
          <Stat
            key={l}
            label={l}
            value={age(at)}
            tone={stale(at) ? "warning" : ""}
            icon="clock"
            hint="Should run every 5 minutes"
          />
        ))}
        <Stat
          label="Files waiting to be scanned"
          value={sys.pendingFiles}
          tone={sys.pendingFiles ? "warning" : ""}
          icon="shield"
        />
        <Stat
          label="Failed emails (latest 100)"
          value={failed.length}
          tone={failed.length ? "danger" : ""}
          icon="mail"
        />
      </Grid>
      {menu}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Switches">
          <Row>
            <span>Online donations</span>
            <Badge tone={data.settings.donationsEnabled ? "success" : "neutral"}>
              {data.settings.donationsEnabled ? "Open" : "Closed"}
            </Badge>
          </Row>
          <Row>
            <span>Email sending</span>
            <Badge tone={failed.length ? "danger" : "success"}>
              {failed.length ? "Check provider" : "No recent failures"}
            </Badge>
          </Row>
          <p className="mt-3 text-sm text-muted">Change switches under Settings.</p>
        </Panel>
        <Panel title="Recent activity">
          {sys.activity.length ? (
            sys.activity.slice(0, 8).map((a) => (
              <Row key={a.id}>
                <span className="min-w-0">{describeActivity(a)}</span>
                <span className="shrink-0 text-xs text-muted">{fmtDate(a.at)}</span>
              </Row>
            ))
          ) : (
            <p className="text-sm text-muted">No activity yet.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

/** Tells people when a dashboard figure may be incomplete, instead of quietly showing zeros. */
export function DashNotes({ notes = [] }) {
  if (!notes.length) return null;
  const errs = notes.filter((n) => n.kind === "error"),
    lim = notes.filter((n) => n.kind === "limit");
  return (
    <div role="status" className="mb-4 rounded-card bg-warning-bg p-4 text-sm text-warning-fg">
      {errs.length > 0 && (
        <p>
          Some figures could not be loaded ({errs.map((n) => n.label).join(", ")}). Refresh the page; if it continues,
          check System health.
        </p>
      )}
      {lim.length > 0 && (
        <p>
          Counts use the most recent {lim[0].limit} records of: {lim.map((n) => n.label).join(", ")}. Older records are
          not included.
        </p>
      )}
    </div>
  );
}
