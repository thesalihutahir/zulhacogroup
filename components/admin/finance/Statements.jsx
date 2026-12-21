import { moneyText } from "@/lib/core/finance-view.js";
import ReportFilters from "@/components/admin/finance/ReportFilters";
import { Badge } from "@/components/ui/core";
import { DocSheet, DocTotals } from "@/components/docs/DocumentLayout";

// Negative figures in brackets as well as red, so they still read as negative on a black-and-white print.
const Money = ({ n }) => <span className={n < 0 ? "text-danger-fg print:text-inherit" : ""}>{moneyText(n)}</span>;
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

/** Profit and loss, trial balance and balance sheet, from loadStatement (lib/finance-page.js). */
export default function Statements({ s }) {
  const { view, from, to, division, months, divisions, canGroup, sheet, pl, tb, bs, byDivision } = s;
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
        divisions={divisions}
        canGroup={canGroup}
      />
      <DocSheet {...sheet}>
        {pl && (
          <div className="space-y-5">
            <div>
              <Table head="Income" rows={pl.income} total={pl.totalIncome} label="Total income" />
            </div>
            <div>
              <Table head="Expenses" rows={pl.expenses} total={pl.totalExpenses} label="Total expenses" />
            </div>
            <DocTotals totals={[[pl.profit >= 0 ? "Profit" : "Loss", <Money key="p" n={pl.profit} />, true]]} />
            {byDivision?.length > 0 && (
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
                    {byDivision.map((x) => (
                      <tr key={x.slug}>
                        <td>{x.name}</td>
                        <td className="num" data-label="Income">
                          <Money n={x.income} />
                        </td>
                        <td className="num" data-label="Expenses">
                          <Money n={x.expenses} />
                        </td>
                        <td className="num" data-label="Profit">
                          <Money n={x.profit} />
                        </td>
                      </tr>
                    ))}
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
