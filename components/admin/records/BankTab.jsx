"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ACCOUNTS, BANK_ACCOUNTS } from "@/lib/core/ledger.js";
import { parseCsv, detectColumns, statementLines } from "@/lib/core/records.js";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select, FileDropzone } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";
import { useRecords, kn, nn, Day } from "./parts";

const POSTABLE = ["4000", "4010", "4020", "4030", "4040", "4050", "4060", "4900", "1100", "1150", "2000", "2400", "2500", "2600", "1000", "1010", "1050", "1020", "3000"];
const ACCOUNT_OPTS = ACCOUNTS.filter((a) => !a.retired && (POSTABLE.includes(a.code) || a.type === "expense")).map((a) => ({
  value: a.code,
  label: `${a.code} ${a.name}`,
}));
const COLS = [
  ["date", "Date"],
  ["description", "Description"],
  ["money_in", "Money in"],
  ["money_out", "Money out"],
  ["amount", "Amount (+ in, - out)"],
  ["balance", "Balance"],
  ["reference", "Reference"],
];

export default function BankTab({ bank, divisions }) {
  const router = useRouter(),
    toast = useToast(),
    { busy, call } = useRecords();
  const [imp, setImp] = useState(null),
    [post, setPost] = useState(null),
    [link, setLink] = useState(null);
  const matchedIds = new Set(bank.statement.map((s) => s.matched).filter(Boolean));
  const onlyBooks = bank.ledger.filter((l) => !matchedIds.has(l.id));
  const unmatched = bank.statement.filter((s) => !s.matched);
  const closing = [...bank.statement].reverse().find((s) => s.balance != null)?.balance ?? null;
  const memo = Object.fromEntries(bank.ledger.map((l) => [l.id, l.memo]));
  const readFile = async (files) => {
    const text = await files[0].text(),
      rows = parseCsv(text),
      det = detectColumns(rows);
    if (det.headerRow < 0) {
      toast.error("No header row with a Date column was found. Export the statement as CSV (Excel) and try again.");
      return;
    }
    setImp({
      rows,
      headerRow: det.headerRow,
      header: det.header,
      map: det.map,
      bank: "Moniepoint",
      name: files[0].name,
    });
  };
  const lines = imp ? statementLines(imp.rows, imp.headerRow, imp.map) : [];
  const colOpts = imp
    ? [
        { value: "", label: "Not in this file" },
        ...imp.header.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` })),
      ]
    : [];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <div className="grid grid-cols-2 gap-3">
          <Select
            value={bank.account}
            onChange={(a) => router.push(`/admin/finance/records?tab=bank&month=${bank.month}&bank=${a}`)}
            options={BANK_ACCOUNTS}
            ariaLabel="Bank account"
          />
          <Select
            value={bank.month}
            onChange={(m) => router.push(`/admin/finance/records?tab=bank&month=${m}&bank=${bank.account}`)}
            options={bank.months}
            ariaLabel="Month"
          />
        </div>
        <Button
          variant="soft"
          size="sm"
          disabled={busy || !unmatched.length}
          onClick={() => call("bank.match", { month: bank.month, account: bank.account }, "Done.")}
        >
          Match automatically
        </Button>
        <Button
          size="sm"
          disabled={busy || !bank.statement.length}
          onClick={() => call("bank.close", { month: bank.month, account: bank.account }, "Reconciliation saved.")}
        >
          {bank.rec ? "Save again" : "Mark as reconciled"}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Bank statement closing", closing === null ? "No balance column" : nn(closing)],
          [`Books closing (${bank.account === "1010" ? "Jaiz" : "Moniepoint"})`, kn(bank.booksClosingKobo)],
          ["On the statement, not in the books", String(unmatched.length)],
          ["In the books, not on the statement", String(onlyBooks.length)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-card p-4 shadow-sm">
            <p className="text-sm text-muted">{l}</p>
            <p className="text-lg font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      {bank.rec && (
        <p className="text-sm text-muted">
          Reconciled by {bank.rec.by} on {new Date(bank.rec.at).toLocaleDateString("en-NG")}
          {bank.rec.unmatchedBank || bank.rec.unmatchedBooks
            ? `, with ${bank.rec.unmatchedBank + bank.rec.unmatchedBooks} item(s) still open`
            : ", fully matched"}
          .
        </p>
      )}
      <FileDropzone
        multiple={false}
        accept=".csv,text/csv"
        onFiles={readFile}
        label="Drop the bank statement (CSV) here"
        hint="Download it from the bank app as CSV or Excel saved as CSV. Importing the same statement twice adds nothing."
      />
      <p className="max-w-2xl text-sm text-muted">
        Each month, every line on the bank statement should match an entry in the books. Lines that match by amount and
        date (within 3 days) pair up automatically. Anything left on the statement is something not yet recorded: record
        it here. Anything left in the books did not reach the bank.
      </p>
      <h3 className="text-base font-semibold">Bank statement</h3>
      <DataTable
        rows={bank.statement}
        empty={<EmptyState icon="file" title="No statement imported for this month" />}
        columns={[
          { key: "date", label: "Date", render: (x) => <Day v={x.date} /> },
          { key: "description", label: "Description", render: (s) => <span className="text-sm">{s.description}</span> },
          { key: "amount", label: "Amount", render: (s) => (s.amount < 0 ? `(${nn(-s.amount)})` : nn(s.amount)) },
          {
            key: "m",
            label: "",
            render: (s) =>
              s.matched ? (
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone="success" dot>
                    {memo[s.matched] ? `Matched: ${memo[s.matched].slice(0, 32)}` : "Matched"}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => call("bank.unlink", { lineId: s.id }, "Unmatched.")}
                  >
                    Undo
                  </Button>
                </span>
              ) : (
                <span className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() =>
                      setPost({
                        line: s,
                        account: s.amount < 0 ? "6160" : "4900",
                        division: "group",
                        memo: s.description,
                      })
                    }
                  >
                    Record
                  </Button>
                  {onlyBooks.some((l) => Math.sign(l.amountKobo) === Math.sign(s.amount)) && (
                    <Button size="sm" variant="outline" onClick={() => setLink({ line: s, journalId: "" })}>
                      Match to an entry
                    </Button>
                  )}
                </span>
              ),
          },
        ]}
      />
      {onlyBooks.length > 0 && (
        <>
          <h3 className="text-base font-semibold">In the books, not on the statement</h3>
          <DataTable
            rows={onlyBooks}
            columns={[
              { key: "date", label: "Date", render: (x) => <Day v={x.date} /> },
              { key: "memo", label: "Entry" },
              {
                key: "amountKobo",
                label: "Amount",
                render: (l) => (l.amountKobo < 0 ? `(${kn(-l.amountKobo)})` : kn(l.amountKobo)),
              },
            ]}
          />
        </>
      )}

      <Drawer
        open={!!imp}
        onClose={() => setImp(null)}
        title={imp ? `Import ${imp.name}` : ""}
        width="sm:max-w-xl"
        footer={
          imp && (
            <>
              <Button variant="outline" size="sm" onClick={() => setImp(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!lines.length || !imp.bank}
                onClick={async () => {
                  if (await call("bank.import", { statement: { bank: imp.bank, account: bank.account, lines } }, "Imported.")) setImp(null);
                }}
              >
                Import {lines.length} line(s)
              </Button>
            </>
          )
        }
      >
        {imp && (
          <div className="space-y-4">
            <Field label="Bank">
              {(p) => <TextInput {...p} value={imp.bank} onChange={(e) => setImp({ ...imp, bank: e.target.value })} />}
            </Field>
            <p className="text-sm text-muted">
              Check that each column is right. Use either Money in and Money out, or one Amount column.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {COLS.map(([k, l]) => (
                <Field key={k} label={l}>
                  {(p) => (
                    <Select
                      {...p}
                      value={imp.map[k] != null ? String(imp.map[k]) : ""}
                      onChange={(v) => {
                        const map = { ...imp.map };
                        if (v === "") delete map[k];
                        else map[k] = Number(v);
                        setImp({ ...imp, map });
                      }}
                      options={colOpts}
                      ariaLabel={l}
                    />
                  )}
                </Field>
              ))}
            </div>
            <p className="text-sm">
              {lines.length} line(s) read
              {lines.length > 0 && `, from ${lines[0].date} to ${lines[lines.length - 1].date}`}.
            </p>
            {lines.slice(0, 5).map((l, i) => (
              <p key={i} className="text-sm text-muted">
                {l.date} · {l.amount < 0 ? `(${nn(-l.amount)})` : nn(l.amount)} · {l.description.slice(0, 60)}
              </p>
            ))}
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!post}
        onClose={() => setPost(null)}
        title="Record a bank line"
        footer={
          post && (
            <>
              <Button variant="outline" size="sm" onClick={() => setPost(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                onClick={async () => {
                  if (
                    await call(
                      "bank.post",
                      { lineId: post.line.id, account: post.account, division: post.division, memo: post.memo },
                      "Recorded."
                    )
                  )
                    setPost(null);
                }}
              >
                Record
              </Button>
            </>
          )
        }
      >
        {post && (
          <div className="space-y-4">
            <p className="text-sm">
              {post.line.date} · {post.line.amount < 0 ? `${nn(-post.line.amount)} out` : `${nn(post.line.amount)} in`}
              <span className="block text-muted">{post.line.description}</span>
            </p>
            <p className="text-sm text-muted">
              A customer paying an invoice is better recorded on the invoice, and a supplier bill on the bill. Use this
              for anything else: bank charges, interest-free money from an owner, a cost with no bill.
            </p>
            <Field label={post.line.amount < 0 ? "What the money paid for" : "Where the money came from"}>
              {(p) => (
                <Select
                  {...p}
                  value={post.account}
                  onChange={(v) => setPost({ ...post, account: v })}
                  options={ACCOUNT_OPTS}
                  ariaLabel="Account"
                />
              )}
            </Field>
            <Field label="Division">
              {(p) => (
                <Select
                  {...p}
                  value={post.division}
                  onChange={(v) => setPost({ ...post, division: v })}
                  options={divisions}
                  ariaLabel="Division"
                />
              )}
            </Field>
            <Field label="Description in the books">
              {(p) => (
                <TextInput {...p} value={post.memo} onChange={(e) => setPost({ ...post, memo: e.target.value })} />
              )}
            </Field>
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!link}
        onClose={() => setLink(null)}
        title="Match to an entry in the books"
        footer={
          link && (
            <>
              <Button variant="outline" size="sm" onClick={() => setLink(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={busy}
                disabled={!link.journalId}
                onClick={async () => {
                  if (await call("bank.link", { lineId: link.line.id, journalId: link.journalId }, "Matched."))
                    setLink(null);
                }}
              >
                Match
              </Button>
            </>
          )
        }
      >
        {link && (
          <div className="space-y-4">
            <p className="text-sm">
              {link.line.date} · {nn(link.line.amount)} · {link.line.description}
            </p>
            <Field label="Entry in the books">
              {(p) => (
                <Select
                  {...p}
                  value={link.journalId}
                  onChange={(v) => setLink({ ...link, journalId: v })}
                  options={onlyBooks
                    .filter((l) => Math.sign(l.amountKobo) === Math.sign(link.line.amount))
                    .map((l) => ({
                      value: l.id,
                      label: `${l.date} · ${kn(Math.abs(l.amountKobo))} · ${l.memo.slice(0, 50)}`,
                    }))}
                  ariaLabel="Entry"
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
    </div>
  );
}
