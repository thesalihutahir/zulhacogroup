import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { fmtDate } from "@/lib/format";
import { BOOKS } from "@/lib/core/books.js";
import { liveBooks, preparedBooks } from "@/lib/books";
import { siteUrl } from "@/lib/api";
import { fingerprint } from "@/lib/verify";
import { DocSheet, DocCard, DocTable } from "@/components/docs/DocumentLayout";
import BooksControls from "@/components/admin/finance/BooksControls";
import { Badge } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Monthly books" };

const k = (m) => "₦" + (m / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (m) => (m < 0 ? `(${k(-m)})` : k(m));
const day = (ms) => (ms ? fmtDate(ms).split(",")[0] : "");
/** "19 Dec 2026 · Customer payment ZG-PR-1 · memo", without repeating the reference the memo already holds. */
const what = (e) =>
  [day(e.date), e.memo && e.ref && e.memo.includes(e.ref) ? e.memo : [`${e.kind}${e.ref ? ` ${e.ref}` : ""}`, e.memo]]
    .flat()
    .filter(Boolean)
    .join(" · ");

export default async function Books({ searchParams }) {
  const staff = await requireStaff();
  if (!can(staff, "finance:reports_view")) redirect("/admin?denied=1");
  if (!moduleOn(await getSettings(), "finance")) redirect("/admin");
  const q = await searchParams;
  const vis = visibleDivisions(staff, "finance:reports_view");
  const scopes = [
    ...(vis === null ? [{ value: "group", label: "Group (all divisions)" }] : []),
    ...divisions.filter((d) => vis === null || vis.includes(d.slug)).map((d) => ({ value: d.slug, label: d.name })),
  ];
  const months = lastMonths(18).map((m) => ({ value: m, label: monthLabel(m) }));
  const month = months.some((m) => m.value === q?.month) ? q.month : months[0].value;
  const scope = scopes.some((s) => s.value === q?.scope) ? q.scope : scopes[0].value;
  const frozen = await preparedBooks(month, scope);
  const b = frozen?.detailKept ? frozen.pack : await liveBooks(month, scope);
  const scopeName = scopes.find((s) => s.value === scope)?.label;
  const check = frozen ? fingerprint(frozen.pack || frozen) : null;
  const dl = (book) => `/api/admin/books?${new URLSearchParams({ month, scope, book })}`;
  const pl = (x) => (
    <DocTable
      columns={["Account", "Amount"]}
      rows={[
        ...x.income.map((r) => [`${r.code} ${r.name}`, k(r.amount)]),
        ["Total income", k(x.totalIncome)],
        ...x.expenses.map((r) => [`${r.code} ${r.name}`, k(r.amount)]),
        ["Total expenses", k(x.totalExpenses)],
        [x.profit >= 0 ? "Profit" : "Loss", signed(x.profit)],
      ]}
    />
  );
  return (
    <div className="space-y-5">
      <div className="space-y-1 print:hidden">
        <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">Monthly books</h1>
        <p className="text-muted">
          Every book the company keeps, made from the ledger. They are prepared automatically on the last day of each
          month at 11:30 pm and can be downloaded at any time.
        </p>
      </div>
      <BooksControls
        month={month}
        scope={scope}
        months={months}
        scopes={scopes}
        prepared={!!frozen}
        canPrepare={can(staff, "finance:journals_post") || can(staff, "finance:periods_close")}
      />
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Badge tone={frozen ? "success" : "neutral"} dot>
          {frozen ? `Prepared ${day(frozen.preparedMs)} by ${frozen.preparedBy}` : "Live, not yet prepared"}
        </Badge>
        <Badge tone={b.balanced ? "success" : "danger"} dot>
          {b.balanced ? "Trial balance agrees" : "Trial balance does not agree"}
        </Badge>
      </div>
      <div className="rounded-card bg-card p-4 shadow-sm print:hidden">
        <p className="mb-2 font-medium">Download as spreadsheets</p>
        <div className="flex flex-wrap gap-2">
          {BOOKS.filter((x) => x.id !== "balance" || scope === "group").map((x) => (
            <a key={x.id} href={dl(x.id)} className="rounded-full bg-tint px-3 py-1.5 text-sm no-underline">
              {x.label}
            </a>
          ))}
        </div>
      </div>
      {frozen && (
        <p className="text-sm text-muted print:hidden">
          Check code for this frozen copy: <strong className="text-fg">{check}</strong>. A printed copy with the same
          code matches these books.
        </p>
      )}
      <DocSheet
        division={scope}
        title="Monthly books"
        subtitle={`${monthLabel(month)} · ${frozen ? "prepared at month end" : "live, not yet prepared"}`}
        panel={[
          ["Scope", scopeName],
          ["Prepared", frozen ? `${day(frozen.preparedMs)} by ${frozen.preparedBy}` : "Not yet (live figures)"],
          ["Status", frozen ? "Frozen" : "Live"],
          ["Trial balance", b.balanced ? "Agrees" : "Does not agree"],
        ]}
        to={{ label: "For", lines: ["Directors", "Accountant"] }}
        boxes={[
          ["Income this month", k(b.profitMonth.totalIncome)],
          [b.profitMonth.profit >= 0 ? "Profit this month" : "Loss this month", signed(b.profitMonth.profit)],
        ]}
        side={{
          label: "Inside",
          lines: ["Cash and bank books", "Sales, expenses, ledgers", "Profit and loss, trial balance"],
        }}
        qr={{
          url: `${siteUrl()}/admin/finance/books?${new URLSearchParams({ month, scope })}`,
          caption: frozen
            ? "Scan to open these books. The check code must match the admin."
            : "Scan to open these books (staff sign-in)",
          code: frozen ? `Check code ${check}` : undefined,
        }}
        thanks="Monthly books pack"
        terms="Frozen at month end. Later corrections appear as new entries, never as edits."
      >
        <div className="grid gap-3 sm:grid-cols-3 print:grid-cols-3">
          <DocCard label="Income this month">
            <p className="text-xl font-semibold tabular-nums">{k(b.profitMonth.totalIncome)}</p>
          </DocCard>
          <DocCard label="Expenses this month">
            <p className="text-xl font-semibold tabular-nums">{k(b.profitMonth.totalExpenses)}</p>
          </DocCard>
          <DocCard label={b.profitMonth.profit >= 0 ? "Profit this month" : "Loss this month"}>
            <p className="text-xl font-semibold tabular-nums">{signed(b.profitMonth.profit)}</p>
          </DocCard>
        </div>

        <section>
          <h3>Cash book</h3>
          {b.cash.length ? (
            b.cash.map((c) => (
              <div key={c.account} className="mb-4">
                <p className="doc-label">
                  {c.name}: opening {signed(c.opening)}, closing {signed(c.closing)}
                </p>
                <DocTable
                  columns={["Date and details", "In", "Out", "Balance"]}
                  rows={c.entries.map((e) => [what(e), e.in ? k(e.in) : "", e.out ? k(e.out) : "", signed(e.balance)])}
                  empty="No movement this month"
                />
              </div>
            ))
          ) : (
            <p className="doc-soft">No money moved this month.</p>
          )}
        </section>

        <section>
          <h3>Sales day book</h3>
          <DocTable
            columns={["Date and details", "Net", "VAT", "Total"]}
            rows={b.sales.map((s) => [
              `${day(s.date)} · ${s.kind}${s.ref ? ` ${s.ref}` : ""}`,
              signed(s.net),
              s.vat ? k(s.vat) : "",
              signed(s.gross),
            ])}
            empty="No sales this month"
          />
        </section>

        <section>
          <h3>Expenses book</h3>
          <DocTable
            columns={["Date and details", "Account", "Amount"]}
            rows={b.expenses.map((e) => [`${day(e.date)} · ${e.memo || e.kind}`, e.accountName, signed(e.amount)])}
            empty="No expenses this month"
          />
        </section>

        <section>
          <h3>Debtors (what customers owe)</h3>
          <dl className="doc-meta">
            {[
              ["Owed at the start", b.debtors.opening],
              ["Invoiced", b.debtors.invoiced],
              ["Received", b.debtors.received],
              ["Owed at the end", b.debtors.closing],
            ].map(([l, v]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd className="tabular-nums">{k(v)}</dd>
              </div>
            ))}
          </dl>
        </section>

        {b.creditors && (b.creditors.opening || b.creditors.billed || b.creditors.closing) ? (
          <section>
            <h3>Creditors (what we owe suppliers)</h3>
            <dl className="doc-meta">
              {[
                ["Owed at the start", b.creditors.opening],
                ["New bills", b.creditors.billed],
                ["Paid", b.creditors.paid],
                ["Owed at the end", b.creditors.closing],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt>{l}</dt>
                  <dd className="tabular-nums">{k(v)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {b.payroll.length > 0 && (
          <section>
            <h3>Payroll</h3>
            <DocTable
              columns={["Pay run", "Cost to company", "Paid"]}
              rows={b.payroll.map((p) => [
                `${day(p.date)} · ${p.ref || p.kind}`,
                p.gross ? k(p.gross) : "",
                p.paid ? k(p.paid) : "",
              ])}
            />
          </section>
        )}

        <section>
          <h3>Profit and loss, this month</h3>
          {pl(b.profitMonth)}
        </section>
        <section>
          <h3>Profit and loss, {month.slice(0, 4)} to date</h3>
          {pl(b.profitYear)}
        </section>

        <section>
          <h3>Trial balance at {monthLabel(month)}</h3>
          <DocTable
            columns={["Account", "Debit", "Credit"]}
            rows={[
              ...b.trialBalance.rows.map((r) => [
                `${r.code} ${r.name}`,
                r.debit ? k(r.debit) : "",
                r.credit ? k(r.credit) : "",
              ]),
              ["Total", k(b.trialBalance.debit), k(b.trialBalance.credit)],
            ]}
          />
        </section>

        {b.balanceSheet && (
          <section>
            <h3>Balance sheet at {monthLabel(month)}</h3>
            <DocTable
              columns={["", "Amount"]}
              rows={[
                ...b.balanceSheet.assets.map((r) => [`${r.code} ${r.name}`, signed(r.amount)]),
                ["Total assets", signed(b.balanceSheet.totalAssets)],
                ...b.balanceSheet.liabilities.map((r) => [`${r.code} ${r.name}`, signed(r.amount)]),
                ["Total liabilities", signed(b.balanceSheet.totalLiabilities)],
                ...b.balanceSheet.equity.map((r) => [`${r.code} ${r.name}`, signed(r.amount)]),
                ["Profit to date", signed(b.balanceSheet.earnings)],
                ["Total equity", signed(b.balanceSheet.totalEquity)],
              ]}
            />
          </section>
        )}

        {b.general.length > 0 && (
          <section>
            <h3>General journal</h3>
            <DocTable
              columns={["Entry", "Debit", "Credit"]}
              rows={b.general.flatMap((j) => [
                [`${day(j.date)} · ${j.kind}${j.ref ? ` ${j.ref}` : ""}${j.reversed ? " (reversed)" : ""}`, "", ""],
                ...j.lines.map((l) => [
                  `    ${l.account} ${l.name} · ${l.division}`,
                  l.debit ? k(l.debit) : "",
                  l.credit ? k(l.credit) : "",
                ]),
              ])}
            />
          </section>
        )}
        <p className="doc-label">
          Made from the ledger on this system. Books start officially on 1 January 2027; earlier figures are opening
          balances. Your accountant should review the chart of accounts before you rely on these for tax or audit.
        </p>
      </DocSheet>
    </div>
  );
}
