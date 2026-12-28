"use client";
import { useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { parseCsv, detectColumns, statementLines } from "@/lib/core/records.js";
import { openPdf, checkStatement, PDF_WORDS } from "@/lib/core/statement-pdf.js";
import { pdfText } from "@/lib/pdf-text";
import { guessSpend } from "@/lib/core/spend.js";
import { EXPENSE_ACCOUNT } from "@/lib/core/ledger.js";
import { dayText } from "@/lib/core/bank-match.js";
import PageHead from "@/components/shell/PageHead";
import { Button, EmptyState } from "@/components/ui/core";
import { IconCircle } from "@/components/ui/app";
import { Drawer } from "@/components/ui/overlay";
import { Head, Item, Items } from "@/components/ui/rows";
import { Field, PasswordInput, Select, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";
import { Hint } from "@/components/admin/jobs/parts";
import { useAct } from "@/components/admin/useAct";

const COLS = [
  ["date", "Date"],
  ["description", "Description"],
  ["money_in", "Money in"],
  ["money_out", "Money out"],
  ["amount", "Amount, + in and - out"],
  ["balance", "Balance"],
  ["reference", "Reference"],
];
const arrow = (x) => (x.in ? "arrow-in" : "arrow-out");
/** "5 Dec to 28 Dec", whichever way round the file runs. */
const spanOf = (lines) => {
  const d = lines.map((l) => l.date).sort();
  const years = d[0].slice(0, 4) !== d.at(-1).slice(0, 4); // a statement of several years names them
  return [...new Set([d[0], d.at(-1)])].map((x) => dayText(x) + (years ? ` ${x.slice(0, 4)}` : "")).join(" to ");
};
const Figure = ({ children }) => <span className="shrink-0 font-semibold tabular-nums">{children}</span>;

/** Match with the bank (approved 27 Dec 2026): one likely pair at a time, then what is left and what is done. */
export default function MatchDesk({ account, name, other, period, empty, left, matched, missing, kinds }) {
  const { busy, run } = useAct(),
    toast = useToast(),
    file = useRef(null);
  const [first, setFirst] = useState(null), // the row the person tapped, shown on the card
    [imp, setImp] = useState(null),
    [reading, setReading] = useState(false),
    [locked, setLocked] = useState(null), // a PDF that needs its password: { name, data, password, wrong }
    [line, setLine] = useState(null),
    [kind, setKind] = useState(""),
    [memo, setMemo] = useState(""),
    [list, setList] = useState(""); // "matched" | "missing"
  const card = left.find((l) => l.id === first && l.match) || left.find((l) => l.match),
    rest = left.filter((l) => l !== card);
  const call = async (action, body, msg) => {
    const r = await run(() => post("/api/admin/records", { action, ...body }), msg);
    play(r ? "success" : "error", { voice: "admin" });
    return r;
  };
  const refuse = (words) => {
    play("error", { voice: "admin" });
    toast.error(words);
  };
  const readPdf = async (name, data, password) => {
    setReading(true);
    try {
      const pdf = openPdf(await pdfText(data, password));
      setLocked(null);
      if (pdf.error) refuse(pdf.error);
      else setImp({ name, ...pdf });
    } catch (err) {
      if (err?.name === "PasswordException") setLocked({ name, data, password: "", wrong: err.code === 2 });
      else refuse("This PDF could not be opened. Download the statement again, or choose CSV.");
    } finally {
      setReading(false);
    }
  };
  const read = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) return readPdf(f.name, await f.arrayBuffer());
    const rows = parseCsv(await f.text()),
      det = detectColumns(rows);
    if (det.headerRow < 0)
      return refuse("No Date column was found. In the bank's app, choose PDF or CSV when you download the statement.");
    setImp({ rows, name: f.name, ...det });
  };
  const lines = imp ? statementLines(imp.rows, imp.headerRow, imp.map) : [],
    misread = !!imp?.read && !checkStatement(imp.read, imp.headerRow, imp.map).ok;
  const openLine = (l) => {
    if (l.match) {
      setFirst(l.id);
      return window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setKind(l.in ? "" : l.charge ? "6160" : EXPENSE_ACCOUNT[guessSpend(l.text)] || "");
    setMemo(l.text);
    setLine(l);
  };
  const options = line ? kinds[line.in ? "in" : "out"] : [];
  const record = async () => {
    const o = options.find((x) => x.value === kind);
    const r = await call(
      "bank.post",
      { lineId: line.id, account: kind, division: o?.division || "group", memo },
      "Recorded and matched."
    );
    if (r) setLine(null);
  };
  const word = (l) => (l.match ? ["Match found", "info"] : l.in ? ["Find out", "danger"] : ["Record it", "warning"]);
  const sub = `${name}${period ? `, ${period}` : ""}${empty ? "" : left.length ? `, ${left.length} left` : ", all matched"}`;
  return (
    <div>
      <PageHead
        title="Match with the bank"
        sub={sub}
        back="/admin/money"
        action={
          <Button
            variant="soft"
            size="sm"
            icon="upload"
            className="!bg-card shadow-sm"
            loading={reading}
            onClick={() => file.current.click()}
          >
            Upload statement
          </Button>
        }
      />
      <input
        ref={file}
        type="file"
        accept=".pdf,.csv,application/pdf,text/csv"
        onChange={read}
        className="hidden"
        aria-label="Bank statement"
      />
      <div className="max-w-3xl">
        {card && (
          <section aria-label="Likely match" className="rounded-card bg-card p-[18px] shadow-sm">
            <p className="text-[13px] text-muted">On the bank statement</p>
            <p className="mt-1.5 flex items-baseline justify-between gap-4">
              <span className="min-w-0 text-muted [overflow-wrap:anywhere]">
                {card.day}, {card.text}
              </span>
              <Figure>{naira(card.amount)}</Figure>
            </p>
            <p className="mt-5 text-[13px] text-muted">Likely match in our books</p>
            <div className="mt-1.5 flex items-center gap-3">
              <IconCircle icon={arrow(card.match)} size={42} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-[15px] font-semibold leading-snug">{card.match.name}</span>
                <span className="block text-[13px] text-muted">{card.match.sub}</span>
              </span>
              <Figure>{naira(card.match.amount)}</Figure>
            </div>
            <div className="mt-5 flex gap-3">
              <Button
                className="flex-1"
                variant="outline"
                disabled={busy}
                onClick={() => call("bank.not", { lineId: card.id, journalId: card.match.id }, "Left for later.")}
              >
                Not this one
              </Button>
              <Button
                className="flex-1"
                loading={busy}
                onClick={() => call("bank.link", { lineId: card.id, journalId: card.match.id }, "Matched.")}
              >
                Match
              </Button>
            </div>
          </section>
        )}
        {empty && (
          <EmptyState icon="bank" title="No bank statement yet">
            Download the statement from the {name} app as a PDF or CSV file, then upload it here. Uploading the same one
            twice adds nothing.
          </EmptyState>
        )}
        {rest.length > 0 && (
          <>
            <Head title="Still to match" className={card ? "" : "!mt-0"} />
            <Items label="Still to match">
              {rest.map((l) => {
                const [status, tone] = word(l);
                return (
                  <Item
                    key={l.id}
                    icon={arrow(l)}
                    title={l.text}
                    sub={l.match || !l.in ? l.day : `${l.day}, not in our books`}
                    value={naira(l.amount)}
                    status={status}
                    statusTone={tone}
                    onClick={() => openLine(l)}
                  />
                );
              })}
            </Items>
          </>
        )}
        {matched.n > 0 && (
          <>
            <Head title="Matched" className={left.length ? "" : "!mt-0"} />
            <Items label="Matched">
              <Item
                icon="check"
                tone="success"
                title={`${matched.n} ${matched.n === 1 ? "payment" : "payments"}`}
                sub={period || "This month and last"}
                value={naira(matched.total)}
                status="Matched"
                statusTone="success"
                onClick={() => setList("matched")}
              />
              {missing.length > 0 && (
                <Item
                  icon="alert"
                  tone="warning"
                  title={`${missing.length} in our books only`}
                  sub="The bank statement does not show them"
                  value={naira(missing.reduce((s, m) => s + m.amount, 0))}
                  status="Look into it"
                  statusTone="warning"
                  onClick={() => setList("missing")}
                />
              )}
            </Items>
          </>
        )}
        <Items label="The other bank" className="mt-6">
          <Item
            href={`/admin/finance/match?bank=${other.id}`}
            icon="bank"
            title={other.name}
            sub="Match this account"
          />
        </Items>
      </div>

      <Drawer
        open={!!imp}
        onClose={() => setImp(null)}
        title="Check the statement"
        footer={
          <Button
            className="flex-1"
            loading={busy}
            disabled={!lines.length || misread}
            onClick={async () => {
              if (await call("bank.import", { statement: { bank: name, account, lines } }, "Added.")) setImp(null);
            }}
          >
            {lines.length ? `Add ${lines.length} ${lines.length === 1 ? "payment" : "payments"}` : "Nothing to add"}
          </Button>
        }
      >
        {imp && (
          <div className="space-y-5">
            <p className="text-muted">
              {imp.name}, for {name}
              {lines.length > 0 && `, ${spanOf(lines)}`}
            </p>
            {misread && <Hint icon="alert">{PDF_WORDS.wrong} Choose the right columns below, or use the CSV.</Hint>}
            {imp.read && !misread && (
              <p className="text-sm text-muted">The payments add up to the balances printed on the statement.</p>
            )}
            {lines.length > 0 && (
              <Items label="The first few" className="!bg-tint !shadow-none">
                {lines.slice(0, 3).map((l, i) => (
                  <Item
                    key={i}
                    compact
                    title={l.description || "No description"}
                    sub={dayText(l.date)}
                    value={`${l.amount < 0 ? "−" : "+"}${naira(Math.abs(l.amount))}`}
                  />
                ))}
              </Items>
            )}
            <p className="text-sm text-muted">If something looks wrong, choose the right column for it.</p>
            <div className="soft-fields grid grid-cols-2 gap-3">
              {COLS.map(([k, label]) => (
                <Field key={k} label={label} className="min-w-0">
                  {(f) => (
                    <Select
                      id={f.id}
                      ariaLabel={label}
                      value={imp.map[k] != null ? String(imp.map[k]) : ""}
                      onChange={(v) => {
                        const map = { ...imp.map };
                        if (v === "") delete map[k];
                        else map[k] = Number(v);
                        setImp({ ...imp, map });
                      }}
                      options={[
                        { value: "", label: "Not in this file" },
                        ...imp.header.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` })),
                      ]}
                    />
                  )}
                </Field>
              ))}
            </div>
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!locked}
        onClose={() => setLocked(null)}
        title="This PDF has a password"
        footer={
          <Button
            className="flex-1"
            loading={reading}
            disabled={!locked?.password}
            onClick={() => readPdf(locked.name, locked.data, locked.password)}
          >
            Open it
          </Button>
        }
      >
        {locked && (
          <form
            className="soft-fields space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (locked.password) readPdf(locked.name, locked.data, locked.password);
            }}
          >
            <Field
              label="Password"
              hint="The bank gives it with the statement. It is used here only and is not kept."
              error={locked.wrong ? "That password did not open the file." : undefined}
            >
              {(f) => (
                <PasswordInput
                  {...f}
                  autoComplete="off"
                  value={locked.password}
                  onChange={(e) => setLocked({ ...locked, password: e.target.value, wrong: false })}
                />
              )}
            </Field>
          </form>
        )}
      </Drawer>

      <Drawer
        open={!!line}
        onClose={() => setLine(null)}
        title={line?.in ? "Money we did not record" : "Record it"}
        footer={
          <Button className="flex-1" loading={busy} disabled={!kind || memo.trim().length < 3} onClick={record}>
            Record it
          </Button>
        }
      >
        {line && (
          <div className="space-y-5">
            <div>
              <p className="text-[1.75rem] font-bold tabular-nums tracking-[-0.03em]">{naira(line.amount)}</p>
              <p className="text-muted">
                {line.day}, {line.text}
              </p>
            </div>
            {line.in && (
              <Hint>
                If a customer sent this, record the payment on their job. It then shows here as a match. Use the form
                below only for other money.
              </Hint>
            )}
            <div className="soft-fields space-y-4">
              <Field label={line.in ? "Where it came from" : "What it paid for"}>
                {(f) => (
                  <Select
                    id={f.id}
                    value={kind}
                    onChange={setKind}
                    ariaLabel={line.in ? "Where it came from" : "What it paid for"}
                    placeholder="Choose"
                    options={options}
                  />
                )}
              </Field>
              <Field label="Description">
                {(f) => <TextInput {...f} value={memo} maxLength={300} onChange={(e) => setMemo(e.target.value)} />}
              </Field>
            </div>
          </div>
        )}
      </Drawer>

      <Drawer open={!!list} onClose={() => setList("")} title={list === "missing" ? "In our books only" : "Matched"}>
        {list === "missing" && (
          <Hint className="mb-4">
            The money may not have reached the bank, or it was recorded twice or under the wrong account.
          </Hint>
        )}
        <Items label={list === "missing" ? "In our books only" : "Matched"} className="!bg-tint !shadow-none">
          {(list === "missing" ? missing : matched.rows).map((r) => (
            <Item
              key={r.id}
              icon={list === "missing" ? arrow(r) : undefined}
              title={r.name}
              sub={r.sub}
              value={naira(r.amount)}
            >
              {list === "matched" && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => call("bank.unlink", { lineId: r.id }, "Undone.")}
                >
                  Undo
                </Button>
              )}
            </Item>
          ))}
        </Items>
      </Drawer>
    </div>
  );
}
