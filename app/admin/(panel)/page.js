import Link from "@/components/ui/Link";
import { requireStaff } from "@/lib/session";
import { loadHome } from "@/lib/home-page";
import { naira } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { Button, EmptyState, Icon } from "@/components/ui/core";
import { IconCircle } from "@/components/ui/app";
import { Head, Item, Items, JobItem } from "@/components/ui/rows";
import CountMoney from "@/components/ui/CountMoney";
import { LowMoney } from "@/components/admin/money/Hero";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

const hello = () => {
  const hour = new Date(Date.now() + 3600000).getUTCHours(); // Lagos
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

export default async function Home({ searchParams }) {
  const staff = await requireStaff();
  const [q, h] = await Promise.all([searchParams, loadHome(staff)]);
  const desk = h.kind === "desk";
  return (
    <div>
      <PageHead
        title={`${hello()}, ${(staff.name || "").split(" ")[0] || "there"}`}
        tools={desk ? ["search", "bell"] : h.canHandOver ? ["search", "scan"] : ["search", "bell"]}
        action={
          h.canCreate && !desk ? (
            <Button href="/admin/jobs/new" icon="plus" size="sm">
              New job
            </Button>
          ) : null
        }
      />
      {q?.denied && (
        <p role="alert" className="mb-4 rounded-card bg-warning-bg p-4 text-warning-fg">
          You do not have access to that page.
        </p>
      )}
      {h.kind === "company" && <Company h={h} />}
      {desk && <Desk h={h} />}
      {h.kind === "work" && <Work h={h} />}
      {h.kind === "system" && (
        <Items label="System">
          <Item href="/admin/system" icon="device" title="System health" sub="Email, uploads and background jobs" />
          <Item href="/admin/users" icon="users" title="Staff and positions" sub="Who can sign in" />
          <Item href="/admin/activity" icon="clock" title="Who did what" sub="Every change, with name and time" />
        </Items>
      )}
    </div>
  );
}

const Needs = ({ needs }) => (
  <section>
    <Head title="Needs you" className="lg:!mt-0" />
    <Items label="Needs you">
      {needs.length ? (
        needs.map((n) => (
          <Item key={n.kind} {...n} tone={n.kind === "issue" ? "danger" : n.kind === "bank" ? "" : "warning"} />
        ))
      ) : (
        <Item icon="check" tone="success" title="Nothing is waiting for you" />
      )}
    </Items>
  </section>
);
const Leads = ({ n }) =>
  n > 0 && (
    <Item
      href="/admin/jobs"
      icon="phone"
      tone="warning"
      title={n === 1 ? "1 person wants a call back" : `${n} people want a call back`}
      sub="Sent from the website"
    />
  );

function Company({ h }) {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start lg:gap-x-5 lg:grid-rows-[auto_1fr]">
      <Link
        href="/admin/money/where"
        className="block rounded-[28px] bg-band p-5 text-on-band no-underline transition-transform active:scale-[0.99] lg:p-7"
      >
        <span className="block text-[13px] text-on-band/75">Total money, all accounts and cash</span>
        <CountMoney value={h.totals.total} className="mt-1.5 block text-[40px] lg:text-[52px]" />
        <LowMoney text={h.totals.low} />
        <span className="mt-1.5 block text-[13px] text-on-band/75 lg:hidden">3 accounts and the cash box</span>
        <span className="mt-5 hidden flex-wrap gap-x-9 gap-y-3 lg:flex">
          {h.totals.places.map((p) => (
            <span key={p.id}>
              <span className="block text-[13px] text-on-band/75">{p.name}</span>
              <span className="block text-lg font-semibold tracking-[-0.02em] tabular-nums">{naira(p.amount)}</span>
            </span>
          ))}
        </span>
      </Link>
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <Needs needs={h.needs} />
      </div>
      {h.seesJobs && (
        <section>
          <Head title="Jobs now" action={{ href: "/admin/jobs", label: "See all" }} />
          {h.jobs.length || h.leads ? (
            <>
              <Items label="Jobs now" className="lg:hidden">
                <Leads n={h.leads} />
                {h.counts.map((c) => (
                  <Item key={c.title} {...c} />
                ))}
                {!h.counts.length && h.openCount > 0 && (
                  <Item icon="briefcase" title={`${h.openCount} open`} sub="Nothing due this week" href="/admin/jobs" />
                )}
              </Items>
              <Items label="Jobs now" className="hidden lg:block">
                <Leads n={h.leads} />
                {h.jobs.map((r) => (
                  <JobItem key={r.id} r={r} />
                ))}
              </Items>
            </>
          ) : (
            <NoJobs canCreate={h.canCreate} />
          )}
        </section>
      )}
    </div>
  );
}
const NoJobs = ({ canCreate }) => (
  <EmptyState
    icon="briefcase"
    title="No jobs yet"
    action={
      canCreate ? (
        <Button href="/admin/jobs/new" icon="plus">
          New job
        </Button>
      ) : null
    }
  >
    Walk-in jobs and online requests will show here.
  </EmptyState>
);

const Tile = ({ href, icon, children, main = false }) => (
  <Link
    href={href}
    className={`flex h-[118px] flex-col justify-between rounded-card p-[18px] text-base font-semibold tracking-[-0.01em] no-underline shadow-sm transition-transform active:scale-[0.97] ${main ? "bg-band text-on-band dark:bg-primary dark:text-on-primary" : "bg-card text-fg"}`}
  >
    {main ? (
      <span className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-white/15">
        <Icon name={icon} size={20} />
      </span>
    ) : (
      <IconCircle icon={icon} size={42} />
    )}
    {children}
  </Link>
);
function Desk({ h }) {
  return (
    <>
      <nav aria-label="Front desk" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile href="/admin/jobs/new" icon="plus" main>
          New job
        </Tile>
        <Tile href="/admin/jobs?owes=1" icon="wallet">
          Take payment
        </Tile>
        {h.canHandOver && (
          <Tile href="/admin/scan" icon="qr">
            Hand over
          </Tile>
        )}
        {h.findsCustomers && (
          <Tile href="/admin/customers" icon="user">
            Find customer
          </Tile>
        )}
      </nav>
      {h.needs.length > 0 && (
        <div>
          <Head title="Needs you" />
          <Items label="Needs you">
            {h.needs.map((n) => (
              <Item key={n.kind} {...n} tone="warning" />
            ))}
          </Items>
        </div>
      )}
      <Head title="Waiting for you" action={{ href: "/admin/jobs", label: "See all" }} />
      <Items label="Waiting for you">
        <Leads n={h.leads} />
        {h.jobs.map((r) => (
          <JobItem key={r.id} r={r} />
        ))}
        {!h.jobs.length && !h.leads && <Item icon="check" tone="success" title="Nobody is waiting" />}
      </Items>
      <Head title="Cash box" />
      <Items label="Cash box">
        <Item
          href="/admin/money/cash"
          icon="coins"
          title={`${naira(h.cashBox)} in the box`}
          sub="Count it before you close"
        />
      </Items>
    </>
  );
}

function Work({ h }) {
  return (
    <>
      {h.needs.length > 0 && <Needs needs={h.needs} />}
      {h.seesJobs && (
        <>
          <Head title="To design and print" action={{ href: "/admin/jobs", label: "See all" }} />
          <Items label="To design and print">
            {h.jobs.map((r) => (
              <JobItem key={r.id} r={r} />
            ))}
            {!h.jobs.length && <Item icon="check" tone="success" title="Nothing to design or print" />}
          </Items>
        </>
      )}
    </>
  );
}
