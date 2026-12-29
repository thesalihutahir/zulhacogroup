"use client";
import { useState } from "react";
import Link from "@/components/ui/Link";
import { useRouter } from "@/lib/navigation";
import PageHead from "@/components/shell/PageHead";
import { Button, EmptyState, Icon } from "@/components/ui/core";
import ConnectOwn from "./ConnectOwn";
import { Num, shortWhen } from "./parts";

/** This page's own search, in the title row of computers. */
export function MailSearch({ start = "", placeholder, onSearch, className = "" }) {
  const [q, setQ] = useState(start);
  return (
    <form
      role="search"
      className={`relative ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(q.trim());
      }}
    >
      <Icon
        name="find"
        size={18}
        className="pointer-events-none absolute left-[18px] top-1/2 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        value={q}
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          if (!e.target.value && start) onSearch("");
        }}
        className="h-11 w-full rounded-full bg-card pl-11 pr-4 text-base text-fg shadow-sm outline-none ring-link transition-shadow placeholder:text-muted hover:shadow-md focus:ring-2 sm:text-[15px]"
      />
    </form>
  );
}

const CARD =
  "press flex min-w-0 flex-col rounded-[28px] p-6 no-underline shadow-sm transition-shadow hover:shadow-md lg:min-h-[470px] lg:p-8";
function Head({ icon, title, sub, dark }) {
  return (
    <div className="flex items-start gap-3.5 lg:gap-4">
      <span
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-[16px] lg:h-14 lg:w-14 lg:rounded-[18px] ${dark ? "bg-white/10 text-[#7BA6C2]" : "bg-tint text-link"}`}
      >
        <Icon name={icon} size={28} />
      </span>
      <span className="min-w-0 flex-1">
        <h2 className="!text-[24px] !font-bold !tracking-[-0.03em] lg:!text-[28px]">{title}</h2>
        <span className={`block truncate text-[13px] lg:text-[14px] ${dark ? "text-white/70" : "text-muted"}`}>
          {sub}
        </span>
      </span>
      <span
        className={`hidden h-10 w-10 shrink-0 place-items-center rounded-full lg:grid ${dark ? "bg-white/10" : "bg-tint"}`}
      >
        <Icon name="right" size={16} />
      </span>
    </div>
  );
}
const Big = ({ n, children, dark }) => (
  <p className="mt-6 flex items-baseline gap-2.5 lg:mt-9">
    <b className="text-[44px] font-bold leading-none tracking-[-0.04em] tabular-nums lg:text-[60px]">
      {n > 98 ? "99+" : n}
    </b>
    <span className={`text-[15px] ${dark ? "text-white/70" : "text-muted"}`}>{children}</span>
  </p>
);

/** What Email opens with: My Inbox, and Company Inbox for those who may use a shared address. */
export default function MailHome({ mine, company, claims, noOwn, now }) {
  const router = useRouter(),
    any = mine || company;
  const search = (q) => q && router.push(`/admin/mail/all?q=${encodeURIComponent(q)}`);
  const rest = company ? company.boxes.length - 4 : 0;
  return (
    <div>
      <PageHead
        title="Email"
        search={
          any ? (
            <MailSearch placeholder="Search all email" onSearch={search} className="hidden w-[260px] lg:block" />
          ) : undefined
        }
        action={
          any && (
            <>
              <Button
                href="/admin/mail/all"
                icon="find"
                size="sm"
                variant="soft"
                className="!bg-card shadow-sm lg:!hidden"
              >
                Search all email
              </Button>
              <Button href="/admin/mail/new" icon="edit" size="sm">
                New email
              </Button>
            </>
          )
        }
      />
      <div className="space-y-4">
        <ConnectOwn claims={claims} />
        {!any && !claims.length && (
          <EmptyState icon="mail" title="No address yet">
            You have no company email yet. The CEO can add one on your page under Settings, Staff.
          </EmptyState>
        )}
        {any && noOwn && (
          <p className="px-1 text-sm text-muted">
            You have no address of your own yet. The CEO can add one on your page under Settings, Staff.
          </p>
        )}
        <div className={`grid gap-4 lg:gap-5 ${mine && company ? "lg:grid-cols-2" : "lg:max-w-[560px]"}`}>
          {mine && (
            <Link href="/admin/mail/mine" className={`${CARD} bg-[#1C1C1C] !text-white dark:bg-[#262626]`}>
              <Head icon="person" title="My Inbox" sub={mine.address} dark />
              <Big n={mine.unread} dark>
                not read
              </Big>
              <ul className="mt-5 divide-y divide-white/10 border-t border-white/10 lg:mt-auto">
                {mine.items.map((m) => (
                  <li key={m.id} className="flex items-baseline gap-3 pt-3 [&:not(:last-child)]:pb-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{m.who}</span>
                      <span className="block truncate text-[13px] text-white/70">{m.subject}</span>
                    </span>
                    <span className="shrink-0 text-[13px] text-white/70">{shortWhen(m.at, now)}</span>
                  </li>
                ))}
                {!mine.items.length && <li className="pt-3 text-[14px] text-white/70">New email shows here.</li>}
              </ul>
            </Link>
          )}
          {company && (
            <Link href="/admin/mail/company" className={`${CARD} bg-card text-fg`}>
              <Head
                icon="buildings"
                title="Company Inbox"
                sub={
                  company.boxes.length === 1
                    ? company.boxes[0].address
                    : `${company.boxes.length} addresses you can open`
                }
              />
              <Big n={company.unread}>not read{company.open > 0 && `, ${company.open} with nobody answering yet`}</Big>
              <ul className="mt-5 divide-y divide-line/70 border-t border-line/70 lg:mt-auto">
                {company.boxes.slice(0, rest === 1 ? 5 : 4).map((b) => (
                  <li key={b.id} className="flex min-h-[22px] items-center gap-3 pt-3 [&:not(:last-child)]:pb-3">
                    <span className="min-w-0 flex-1 truncate text-[15px]">
                      <b className="font-semibold">{b.label}</b>
                      <span className="ml-2 text-[13px] text-muted">{b.about}</span>
                    </span>
                    {b.unread ? <Num n={b.unread} /> : <span className="text-[13px] text-muted">All read</span>}
                  </li>
                ))}
                {rest > 1 && <li className="pt-3 text-[13px] font-medium text-link">and {rest} more</li>}
              </ul>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
