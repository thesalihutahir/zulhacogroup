import Link from "next/link";
import { requireCustomer } from "@/lib/session";
import { loadAccount } from "@/lib/account-data";
import NeedsYou from "@/components/account/NeedsYou";
import { PageHeader, QuickActions, Section, RowList, Row } from "@/components/ui/app";
import { Avatar, Button, EmptyState, Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false } };

/** Account home: what needs the customer now, quick actions, recent jobs. */
export default async function Account() {
  const me = await requireCustomer();
  const { name, photo, jobs, invoices, todo } = await loadAccount(me);
  const active = jobs.filter((j) => j.state === "open").length;
  const due = invoices.filter((i) => i.outstanding > 0).length;
  return (
    <div className="wrap max-w-3xl pb-10 pt-4">
      <PageHeader
        title={name ? `Hello, ${name.split(" ")[0]}` : "Your account"}
        sub={me.email}
        action={
          <Link
            href="/account/profile"
            aria-label="Profile"
            className="grid h-11 w-11 place-items-center rounded-full bg-card text-fg shadow-sm"
          >
            {photo ? <Avatar name={name || me.email} src={photo} size={44} /> : <Icon name="user" size={20} />}
          </Link>
        }
      />
      <NeedsYou todo={todo} />
      {todo.length > 1 && (
        <RowList className="mt-3" label="More things that need you">
          {todo
            .slice(1, 4)
            .map((t) =>
              t.kind === "invoice" ? (
                <Row
                  key={t.key}
                  href={`/invoice/${encodeURIComponent(t.invoice.number)}`}
                  icon="receipt"
                  title="Invoice to pay"
                  sub={
                    t.invoice.due
                      ? `Due ${new Date(`${t.invoice.due}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                      : t.invoice.number
                  }
                  value={`₦${t.invoice.outstanding.toLocaleString("en-NG")}`}
                />
              ) : (
                <Row
                  key={t.key}
                  href={`/account/jobs/${t.job.ref}`}
                  icon={t.kind === "quote" ? "quote" : "image"}
                  title={t.kind === "quote" ? "Quote ready" : "Proof to approve"}
                  sub={`${t.job.title} · ${t.job.ref}`}
                />
              )
            )}
        </RowList>
      )}
      <QuickActions
        className="mt-4"
        items={[
          { icon: "plus", label: "New request", href: "/request-quote" },
          { icon: "box", label: active ? `Jobs (${active})` : "Jobs", href: "/account/jobs" },
          { icon: "wallet", label: due ? `Payments (${due})` : "Payments", href: "/account/payments" },
          { icon: "phone", label: "Contact", href: "/contact" },
        ]}
      />
      <Section title="Recent jobs" action={jobs.length > 3 ? { href: "/account/jobs", label: "See all" } : null}>
        {jobs.length ? (
          <RowList>
            {jobs.slice(0, 3).map((j) => (
              <Row
                key={j.id}
                href={`/account/jobs/${j.ref}`}
                icon="box"
                title={j.title}
                sub={j.ref}
                status={j.status}
                tone={j.tone}
              />
            ))}
          </RowList>
        ) : (
          <EmptyState
            icon="box"
            title="No jobs yet"
            action={
              <Button href="/request-quote" icon="plus">
                Request a quote
              </Button>
            }
          >
            Send your first request and it will appear here.
          </EmptyState>
        )}
      </Section>
    </div>
  );
}
