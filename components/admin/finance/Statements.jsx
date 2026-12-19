import { visibleDivisions } from "@/lib/rbac";
import { loadBalances } from "@/lib/ledger";
import { divisions } from "@/lib/content";
import { profitAndLoss, trialBalance, balanceSheet } from "@/lib/core/ledger.js";
import { currentMonth } from "@/lib/core/metrics.js";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { naira } from "@/lib/format";
import ReportFilters from "@/components/admin/finance/ReportFilters";
import { Badge } from "@/components/ui/core";
import { DocSheet, DocTotals } from "@/components/docs/DocumentLayout";
import { siteUrl } from "@/lib/api";

// Negative figures in brackets as well as red, so they still read as negative on a black-and-white print.
const Money = ({ n }) => (
  <span className={n < 0 ? "text-danger-fg print:text-inherit" : ""}>
    {n < 0 ? `(${naira(-n / 100)})` : naira(n / 100)}
  </span>
);
const Table = ({ head, rows, total, label }) => (
  <table className="doc-table">
    <thead>
      <tr>
        <th>{head}</th>
        <th className="text-right">Amount</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((r) => (
        <tr key={r.code}>
          <td>
            {r.code} {r.name}
          </td>
          <td className="num">
            <Money n={r.amount} />
          </td>
        </tr>
      ))}
      {total !== undefined && (
        <tr className="total">
          <td>{label}</td>
          <td className="num">
            <Money n={total} />
          </td>
        </tr>
      )}
    </tbody>
  </table>
);

/** Profit and loss, trial balance and balance sheet (server component). `view` is "pl", "tb" or "bs". */
export default async function Statements({ staff, q, view: asked }) {
  const vis = visibleDivisions(staff, "finance:reports_view"),
    canGroup = vis === null;
  const months = lastMonths(18).map((m) => ({ value: m, label: monthLabel(m) })),
    cur = currentMonth();
  const valid = (m) => (/^\d{4}-\d{2}$/.test(m || "") ? m : null);
  let from = valid(q?.from) || cur.slice(0, 4) + "-01",
    to = valid(q?.to) || cur;
  if (from > to) [from, to] = [to, from];
  let division = q?.division || "";
  if (!canGroup && !vis.includes(division)) division = vis[0] || "";
  const view = asked === "bs" && !canGroup ? "pl" : asked;
  const rows = await loadBalances(),
    divs = divisions.filter((d) => canGroup || vis.includes(d.slug));
  const opts = { from, to, division: division || null };
  const pl = view === "pl" ? profitAndLoss(rows, opts) : null,
    tb = view === "tb" ? trialBalance(rows, { upToMonth: to, division: division || null }) : null,
    bs = view === "bs" && canGroup ? balanceSheet(rows, { upToMonth: to }) : null;
  const title = view === "pl" ? "Profit and loss" : view === "tb" ? "Trial balance" : "Balance sheet",
    scope = division ? divisions.find((d) => d.slug === division)?.name : "Group, all divisions";
  return (
    <div className="space-y-5">
      <p className="text-muted print:hidden">
        Live from the ledger. Divisions and the Group update the moment something is posted.
      </p>
      <ReportFilters
        view={view}
        from={from}
        to={to}
        division={division}
        months={months}
        divisions={divs.map((d) => ({ slug: d.slug, name: d.name }))}
        canGroup={canGroup}
      />
      <DocSheet
        division={division || "group"}
        title={title}
        type="statement"
        subtitle={
          view === "bs" || view === "tb"
            ? `As at the end of ${monthLabel(to)}`
            : `${monthLabel(from)} to ${monthLabel(to)}`
        }
        panel={[
          ["Scope", scope],
          ["Period", view === "pl" ? `${monthLabel(from)} to ${monthLabel(to)}` : `To ${monthLabel(to)}`],
          ["Prepared", `${new Date(Date.now() + 3600000).toISOString().slice(0, 10)}, live from the ledger`],
        ]}
        to={{ label: "For", lines: ["Directors", "Accountant"] }}
        boxes={
          pl
            ? [
                ["Income", naira(pl.totalIncome / 100)],
                [pl.profit >= 0 ? "Profit" : "Loss", naira(Math.abs(pl.profit) / 100)],
              ]
            : tb
              ? [
                  ["Total debits", naira(tb.debit / 100)],
                  ["Total credits", naira(tb.credit / 100)],
                ]
              : bs
                ? [
                    ["Total assets", naira(bs.totalAssets / 100)],
                    ["Total equity", naira(bs.totalEquity / 100)],
                  ]
                : []
        }
        side={{ label: "Prepared by", lines: ["Finance, from the system", "Reviewed by: ____________"] }}
        qr={{
          url: `${siteUrl()}/admin/finance?${new URLSearchParams({ view, from, to, ...(division ? { division } : {}) })}`,
          caption: "Scan to open the live report (staff sign-in)",
        }}
        thanks={title}
        terms="Prepared from postings in the system. Revenue is recognised when an invoice is issued, and expenses when they are marked paid. Your accountant should review it before it is used for statutory reporting."
      >
        {pl && (
          <div className="space-y-5">
            <div>
              <Table head="Income" rows={pl.income} total={pl.totalIncome} label="Total income" />
            </div>
            <div>
              <Table head="Expenses" rows={pl.expenses} total={pl.totalExpenses} label="Total expenses" />
            </div>
            <DocTotals totals={[[pl.profit >= 0 ? "Profit" : "Loss", <Money key="p" n={pl.profit} />, true]]} />
            {canGroup && !division && (
              <div>
                <h3>By division</h3>
                <table className="doc-table stack">
                  <thead>
                    <tr>
                      <th>Division</th>
                      <th className="text-right">Income</th>
                      <th className="text-right">Expenses</th>
                      <th className="text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...divisions.map((d) => d.slug), "group"].map((d) => {
                      const x = profitAndLoss(rows, { from, to, division: d });
                      return x.totalIncome || x.totalExpenses ? (
                        <tr key={d}>
                          <td>{divisions.find((y) => y.slug === d)?.name || "Head office (no division)"}</td>
                          <td className="num" data-label="Income">
                            <Money n={x.totalIncome} />
                          </td>
                          <td className="num" data-label="Expenses">
                            <Money n={x.totalExpenses} />
                          </td>
                          <td className="num" data-label="Profit">
                            <Money n={x.profit} />
                          </td>
                        </tr>
                      ) : null;
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {tb && (
          <div>
            <table className="doc-table stack">
              <thead>
                <tr>
                  <th>Account</th>
                  <th className="text-right">Debit</th>
                  <th className="text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {tb.rows.map((r) => (
                  <tr key={r.code}>
                    <td>
                      {r.code} {r.name}
                    </td>
                    <td className="num" data-label="Debit">
                      {r.debit ? <Money n={r.debit} /> : ""}
                    </td>
                    <td className="num" data-label="Credit">
                      {r.credit ? <Money n={r.credit} /> : ""}
                    </td>
                  </tr>
                ))}
                <tr className="total">
                  <td>Total</td>
                  <td className="num" data-label="Debit">
                    <Money n={tb.debit} />
                  </td>
                  <td className="num" data-label="Credit">
                    <Money n={tb.credit} />
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-3">
              <Badge tone={tb.debit === tb.credit ? "success" : "danger"} dot>
                {tb.debit === tb.credit ? "Debits equal credits" : "Out of balance"}
              </Badge>
            </p>
          </div>
        )}
        {bs && (
          <div className="space-y-5">
            <div>
              <Table head="Assets" rows={bs.assets} total={bs.totalAssets} label="Total assets" />
            </div>
            <div>
              <Table head="Liabilities" rows={bs.liabilities} total={bs.totalLiabilities} label="Total liabilities" />
            </div>
            <div>
              <Table
                head="Equity"
                rows={[...bs.equity, { code: "", name: "Profit to date", amount: bs.earnings }]}
                total={bs.totalEquity}
                label="Total equity"
              />
            </div>
            <Badge tone={bs.balanced ? "success" : "danger"} dot>
              {bs.balanced ? "Assets equal liabilities plus equity" : "Out of balance"}
            </Badge>
          </div>
        )}
      </DocSheet>
    </div>
  );
}
