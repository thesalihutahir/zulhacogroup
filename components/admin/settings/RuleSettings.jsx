"use client";
import { Field, Select } from "@/components/ui/forms";
import { Head } from "@/components/ui/rows";
import { naira } from "@/lib/format";
import { show } from "@/components/admin/jobs/TakePayment";
import AmountInput from "@/components/admin/money/AmountInput";
import { BIZ, Note, Part, Switches, Text, num, upTo } from "./parts";

const SECOND = [
  { value: "off", label: "Each person chooses" },
  { value: "executives", label: "CEO, CFO and Super Admin must" },
  { value: "all", label: "Everyone must" },
];
const PARTS = [
  ["finance", "Invoices, ledger and reports"],
  ["expenses", "Expenses"],
  ["payroll", "Payroll"],
  ["inventory", "Stock and suppliers"],
  ["people", "Staff details"],
];

/** Settings > Rules and limits: who may spend what, reply times, the second step, and the parts of the system in use. */
export default function RuleSettings({ settings: s, allow }) {
  const biz = allow.biz ? "" : BIZ,
    l = s.spendLimits || {};
  return (
    <div className="max-w-2xl">
      <Part
        first
        title="Spending without asking"
        locked={biz}
        rows={[
          ["Staff", upTo(l.staffUpTo)],
          ["Either director", upTo(l.eitherDirectorUpTo)],
          ["CFO", upTo(l.cfoUpTo)],
          ["Above that", "Both directors approve"],
        ]}
        start={() => ({ staffUpTo: l.staffUpTo || 0, eitherDirectorUpTo: l.eitherDirectorUpTo, cfoUpTo: l.cfoUpTo })}
        body={(f) => ({
          spendLimits: {
            eitherDirectorUpTo: num(f.eitherDirectorUpTo),
            cfoUpTo: num(f.cfoUpTo),
            staffUpTo: num(f.staffUpTo),
          },
        })}
      >
        {(f, set) => (
          <>
            <Text
              f={f}
              set={set}
              k="staffUpTo"
              label="Staff, up to (₦)"
              inputMode="numeric"
              hint="0: a director approves everything."
            />
            <Text f={f} set={set} k="eitherDirectorUpTo" label="Either director, up to (₦)" inputMode="numeric" />
            <Text f={f} set={set} k="cfoUpTo" label="CFO, up to (₦)" inputMode="numeric" />
          </>
        )}
      </Part>
      <Part
        title="Low money warning"
        locked={biz}
        rows={[["Warn when the total is under", s.lowMoneyBelow ? naira(s.lowMoneyBelow) : "No warning"]]}
        start={() => ({ lowMoneyBelow: s.lowMoneyBelow ? show(s.lowMoneyBelow) : "" })}
        body={(f) => ({ lowMoneyBelow: num(f.lowMoneyBelow) })}
      >
        {(f, set) => (
          <Field
            label="Warn when the total is under (₦)"
            hint="All accounts and cash together. It shows on the Money and Home cards. Empty: no warning."
          >
            {(p) => <AmountInput {...p} value={f.lowMoneyBelow} onChange={(v) => set("lowMoneyBelow", v)} />}
          </Field>
        )}
      </Part>
      <Head title="Price cuts" />
      <Switches
        label="Price cuts"
        locked={biz}
        rows={[
          {
            k: "self",
            title: "Directors can approve their own",
            sub: "Quotes they made below the list price",
            on: !!s.allowSelfApproval,
            body: (on) => ({ allowSelfApproval: on }),
          },
        ]}
      />
      <Part
        title="Reply times"
        rows={[
          ["Remind us after", `${s.warnAfterMinutes} minutes`],
          ["Reply within", `${s.responseTargetMinutes} minutes`],
        ]}
        start={() => ({ warnAfterMinutes: s.warnAfterMinutes, responseTargetMinutes: s.responseTargetMinutes })}
        body={(f) => ({
          warnAfterMinutes: num(f.warnAfterMinutes),
          responseTargetMinutes: num(f.responseTargetMinutes),
        })}
      >
        {(f, set) => (
          <>
            <Text f={f} set={set} k="warnAfterMinutes" label="Remind us after (minutes)" inputMode="numeric" />
            <Text
              f={f}
              set={set}
              k="responseTargetMinutes"
              label="Reply within (minutes)"
              inputMode="numeric"
              hint="Counted during opening hours only."
            />
          </>
        )}
      </Part>
      <Head title="Company email" />
      <Switches
        label="Company email"
        locked={biz}
        rows={[
          {
            k: "copies",
            title: "Send copies to Gmail",
            sub: "For contact@, info@, accounts@ and the divisions. Staff emails never go to Gmail.",
            on: !!s.mailCopies,
            body: (on) => ({ mailCopies: on }),
          },
        ]}
      />
      {/* The technical account's own; nobody else could change them. */}
      {allow.tech && (
        <>
          <Part
            title="Second step at sign-in"
            rows={[["Who must use it", SECOND.find((o) => o.value === (s.require2fa || "off")).label]]}
            start={() => ({ require2fa: s.require2fa || "off" })}
            body={(f) => f}
          >
            {(f, set) => (
              <Field label="Who must use it" hint="They set it up the next time they sign in.">
                {(p) => <Select {...p} value={f.require2fa} onChange={(v) => set("require2fa", v)} options={SECOND} />}
              </Field>
            )}
          </Part>
          <Head title="Parts in use" />
          <Switches
            label="Parts in use"
            rows={PARTS.map(([k, title]) => ({
              k,
              title,
              on: s.modules?.[k] !== false,
              body: (on) => ({ modules: { [k]: on } }),
            }))}
          />
          <Note>Switching a part off hides it. Nothing is deleted.</Note>
        </>
      )}
    </div>
  );
}
