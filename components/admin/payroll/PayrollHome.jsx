"use client";
import { useEffect, useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { naira, plainMoney } from "@/lib/format";
import { currentMonth } from "@/lib/core/metrics.js";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { Button, EmptyState, Icon } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";
import PageHead from "@/components/shell/PageHead";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select, Switch } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { useAct } from "../useAct";

const RUN_TONE = {
  draft: "neutral",
  pending_approval: "warning",
  approved: "info",
  paying: "warning",
  paid: "success",
  cancelled: "danger",
};
const RUN_LABEL = {
  draft: "Draft",
  pending_approval: "Needs approval",
  approved: "To pay",
  paying: "Being paid",
  paid: "Paid",
  cancelled: "Cancelled",
};
const num = (v) => Number(String(v).replace(/,/g, "")) || 0;
const k = (m) => m / 100;
const newRule = () => ({
  id: `r${Date.now().toString(36)}`,
  label: "",
  kind: "percent",
  base: "gross",
  value: "",
  side: "employee",
  category: "other",
  reducesTax: false,
});

export default function PayrollHome({ runs, staff, config, canPrepare, canApprove, divisions, paystack }) {
  const router = useRouter(),
    { busy, run } = useAct();
  const [tab, setTab] = useState("runs"),
    [nr, setNr] = useState(null),
    [pf, setPf] = useState(null),
    [banks, setBanks] = useState(null),
    [cfg, setCfg] = useState(() => ({
      ...config,
      deductions: config.deductions.map((d) => ({
        ...d,
        value: d.kind === "fixed" ? plainMoney(d.value) : String(d.value),
      })),
      taxBands: config.taxBands.map((b) => ({ upTo: plainMoney(b.upTo), rate: String(b.rate) })),
    }));
  const months = lastMonths(6).map((m) => ({ value: m, label: monthLabel(m) }));
  useEffect(() => {
    if (pf && banks === null && paystack)
      fetch("/api/admin/payroll/banks")
        .then((r) => r.json())
        .then((j) => setBanks(j.banks || []))
        .catch(() => setBanks([]));
  }, [pf, banks, paystack]);
  const startProfile = (s) => {
    const p = s.profile || {};
    setPf({
      uid: s.uid,
      name: s.name,
      basic: plainMoney(p.basic || ""),
      allowances: (p.allowances || []).map((a) => ({ ...a, amount: plainMoney(a.amount) })),
      active: p.active !== false,
      costDivision: p.costDivision || "",
      bank: {
        bankCode: p.bank?.bankCode || "",
        bankName: p.bank?.bankName || "",
        accountNumber: p.bank?.accountNumber || "",
        accountName: p.bank?.accountName || "",
      },
    });
  };
  const saveProfile = async () => {
    const hasBank = pf.bank.accountNumber || pf.bank.bankCode;
    if (
      await run(
        () =>
          post("/api/admin/payroll/profile", {
            uid: pf.uid,
            basic: num(pf.basic),
            allowances: pf.allowances.filter((a) => a.label).map((a) => ({ label: a.label, amount: num(a.amount) })),
            active: pf.active,
            costDivision: pf.costDivision || null,
            bank: hasBank ? pf.bank : null,
          }),
        "Profile saved."
      )
    )
      setPf(null);
  };
  const saveCfg = () =>
    run(
      () =>
        post("/api/admin/payroll/config", {
          taxLabel: cfg.taxLabel || "Income tax",
          approvalsRequired: Number(cfg.approvalsRequired),
          deductions: cfg.deductions.filter((d) => d.label).map((d) => ({ ...d, value: num(d.value) })),
          taxBands: cfg.taxBands
            .filter((b) => b.rate !== "")
            .map((b) => ({ upTo: b.upTo === "" ? null : num(b.upTo), rate: num(b.rate) })),
        }),
      "Payroll rules saved."
    );
  const tabs = [
    { id: "runs", label: "Months" },
    ...(canPrepare ? [{ id: "profiles", label: "People" }] : []),
    ...(canApprove ? [{ id: "rules", label: "Rules" }] : []),
  ];
  return (
    <div className="space-y-5">
      <PageHead
        title="Payroll"
        action={
          canPrepare && (
            <Button icon="plus" size="sm" onClick={() => setNr({ month: currentMonth() })}>
              Prepare pay
            </Button>
          )
        }
      />
      {tabs.length > 1 && <Tabs tabs={tabs} value={tab} onChange={setTab} />}
      {tab === "runs" && (
        <div className="max-w-2xl">
          {runs.length ? (
            <Items label="Pay by month">
              {runs.map((r) => (
                <Item
                  key={r.id}
                  href={`/admin/payroll/${r.id}`}
                  icon="wallet"
                  title={r.title}
                  sub={`${r.count} ${r.count === 1 ? "person" : "people"}`}
                  value={naira(k(r.net))}
                  status={RUN_LABEL[r.status]}
                  statusTone={RUN_TONE[r.status]}
                />
              ))}
            </Items>
          ) : (
            <EmptyState icon="wallet" title="Nobody has been paid here yet">
              Add each person’s pay and bank under People, then prepare the month.
            </EmptyState>
          )}
        </div>
      )}
      {tab === "profiles" && (
        <div className="max-w-2xl">
          <Items label="People">
            {staff.map((s) => (
              <Item
                key={s.uid}
                onClick={() => startProfile(s)}
                icon="user"
                title={s.name}
                sub={
                  s.profile?.bank?.accountNumber
                    ? `${s.profile.bank.bankName || "Bank"}, ${s.profile.bank.confirmed ? "name confirmed" : "name not checked"}`
                    : "No bank account yet"
                }
                value={s.profile?.basic ? naira(s.profile.basic) : undefined}
                status={!s.profile?.basic ? "Add pay" : s.profile.active === false ? "Not paid here" : undefined}
                statusTone={!s.profile?.basic ? "warning" : "neutral"}
              />
            ))}
          </Items>
          <p className="mt-4 px-2 text-[13px] text-muted">Only people who prepare payroll see these bank details.</p>
        </div>
      )}
      {tab === "rules" && (
        <div className="max-w-3xl space-y-5">
          <p className="rounded-2xl bg-warning-bg p-4 text-sm text-warning-fg">
            No tax or pension rates are built into the system. Your accountant should supply the current rules, and you
            should check a test run against their own figures before paying anyone.
          </p>
          <div className="space-y-3 rounded-card bg-card p-5 shadow-sm">
            <h2 className="!text-[1rem] !font-semibold">Deductions and employer contributions</h2>
            {cfg.deductions.map((d, i) => (
              <div key={d.id} className="space-y-3 rounded-2xl bg-panel/50 p-3">
                <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
                  <TextInput
                    aria-label="Name"
                    placeholder="Name (e.g. Pension)"
                    value={d.label}
                    onChange={(e) =>
                      setCfg({
                        ...cfg,
                        deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)),
                      })
                    }
                  />
                  <Select
                    value={d.side}
                    onChange={(v) =>
                      setCfg({ ...cfg, deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, side: v } : x)) })
                    }
                    ariaLabel="Who pays"
                    options={[
                      { value: "employee", label: "Taken from the employee" },
                      { value: "employer", label: "Paid by the company" },
                    ]}
                  />
                  <Select
                    value={d.category}
                    onChange={(v) =>
                      setCfg({
                        ...cfg,
                        deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, category: v } : x)),
                      })
                    }
                    ariaLabel="Type"
                    options={[
                      { value: "pension", label: "Pension" },
                      { value: "tax", label: "Tax" },
                      { value: "other", label: "Other" },
                    ]}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-center">
                  <Select
                    value={d.kind}
                    onChange={(v) =>
                      setCfg({ ...cfg, deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, kind: v } : x)) })
                    }
                    ariaLabel="Kind"
                    options={[
                      { value: "percent", label: "Percent" },
                      { value: "fixed", label: "Fixed amount (₦)" },
                    ]}
                  />
                  {d.kind === "fixed" ? (
                    <MoneyInput
                      aria-label="Value"
                      placeholder="₦"
                      value={d.value}
                      onChange={(v) =>
                        setCfg({ ...cfg, deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, value: v } : x)) })
                      }
                    />
                  ) : (
                    <TextInput
                      aria-label="Value"
                      inputMode="decimal"
                      placeholder="%"
                      value={d.value}
                      onChange={(e) =>
                        setCfg({
                          ...cfg,
                          deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, value: e.target.value } : x)),
                        })
                      }
                    />
                  )}
                  {d.kind === "percent" ? (
                    <Select
                      value={d.base}
                      onChange={(v) =>
                        setCfg({ ...cfg, deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, base: v } : x)) })
                      }
                      ariaLabel="Of"
                      options={[
                        { value: "gross", label: "of gross pay" },
                        { value: "basic", label: "of basic pay" },
                      ]}
                    />
                  ) : (
                    <span />
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCfg({ ...cfg, deductions: cfg.deductions.filter((_, n) => n !== i) })}
                  >
                    Remove
                  </Button>
                </div>
                {d.side === "employee" && (
                  <Switch
                    checked={!!d.reducesTax}
                    onChange={(v) =>
                      setCfg({
                        ...cfg,
                        deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, reducesTax: v } : x)),
                      })
                    }
                    label="Reduces taxable pay"
                  />
                )}
              </div>
            ))}
            <Button
              variant="soft"
              size="sm"
              icon="plus"
              onClick={() => setCfg({ ...cfg, deductions: [...cfg.deductions, newRule()] })}
            >
              Add a rule
            </Button>
          </div>
          <div className="space-y-3 rounded-card bg-card p-5 shadow-sm">
            <h2 className="!text-[1rem] !font-semibold">Income tax bands</h2>
            <p className="text-sm text-muted">
              Yearly bands, applied progressively. Leave “up to” empty for the last band. With no bands, no income tax
              is calculated.
            </p>
            <Field label="Name on payslips">
              {(p) => (
                <TextInput
                  {...p}
                  value={cfg.taxLabel || ""}
                  onChange={(e) => setCfg({ ...cfg, taxLabel: e.target.value })}
                />
              )}
            </Field>
            {cfg.taxBands.map((b, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <MoneyInput
                  aria-label="Up to (yearly ₦)"
                  placeholder="Up to (yearly ₦)"
                  value={b.upTo}
                  onChange={(typed) =>
                    setCfg({
                      ...cfg,
                      taxBands: cfg.taxBands.map((x, n) => (n === i ? { ...x, upTo: typed } : x)),
                    })
                  }
                />
                <TextInput
                  aria-label="Rate %"
                  inputMode="decimal"
                  placeholder="Rate %"
                  value={b.rate}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      taxBands: cfg.taxBands.map((x, n) => (n === i ? { ...x, rate: e.target.value } : x)),
                    })
                  }
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCfg({ ...cfg, taxBands: cfg.taxBands.filter((_, n) => n !== i) })}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              variant="soft"
              size="sm"
              icon="plus"
              onClick={() => setCfg({ ...cfg, taxBands: [...cfg.taxBands, { upTo: "", rate: "" }] })}
            >
              Add a band
            </Button>
          </div>
          <div className="rounded-card bg-card p-5 shadow-sm">
            <Field label="How many people must approve pay" hint="The person who prepared it can never approve it.">
              {(p) => (
                <Select
                  {...p}
                  value={String(cfg.approvalsRequired)}
                  onChange={(v) => setCfg({ ...cfg, approvalsRequired: v })}
                  ariaLabel="Approvals"
                  options={[
                    { value: "1", label: "One approval" },
                    { value: "2", label: "Two approvals" },
                    { value: "3", label: "Three approvals" },
                  ]}
                />
              )}
            </Field>
          </div>
          <Button size="lg" loading={busy} onClick={saveCfg}>
            Save payroll rules
          </Button>
        </div>
      )}

      <Drawer
        open={!!nr}
        onClose={() => setNr(null)}
        title="Prepare pay"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setNr(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                const r = await run(
                  () => post("/api/admin/payroll", { action: "run.create", month: nr.month }),
                  "Prepared. Check it, then ask for approval."
                );
                if (r?.id) router.push(`/admin/payroll/${r.id}`);
              }}
            >
              Prepare
            </Button>
          </>
        }
      >
        {nr && (
          <div className="space-y-4">
            <Field label="Month">
              {(p) => (
                <Select
                  {...p}
                  value={nr.month}
                  onChange={(v) => setNr({ month: v })}
                  ariaLabel="Month"
                  options={months}
                />
              )}
            </Field>
            <p className="text-sm text-muted">
              Everyone with pay set up is added. You can change one person’s pay before asking for approval.
            </p>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!pf}
        onClose={() => setPf(null)}
        title={pf ? `${pf.name}’s pay` : ""}
        width="sm:max-w-lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPf(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} onClick={saveProfile}>
              Save
            </Button>
          </>
        }
      >
        {pf && (
          <div className="space-y-4">
            <Field label="Monthly basic pay (₦)">
              {(p) => <MoneyInput {...p} value={pf.basic} onChange={(typed) => setPf({ ...pf, basic: typed })} />}
            </Field>
            <div className="space-y-2">
              <p className="field-label !mb-0">Allowances (monthly)</p>
              {pf.allowances.map((a, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
                  <TextInput
                    aria-label="Allowance"
                    placeholder="e.g. Transport"
                    value={a.label}
                    onChange={(e) =>
                      setPf({
                        ...pf,
                        allowances: pf.allowances.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)),
                      })
                    }
                  />
                  <MoneyInput
                    aria-label="Amount"
                    placeholder="₦"
                    value={a.amount}
                    onChange={(typed) =>
                      setPf({
                        ...pf,
                        allowances: pf.allowances.map((x, n) => (n === i ? { ...x, amount: typed } : x)),
                      })
                    }
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPf({ ...pf, allowances: pf.allowances.filter((_, n) => n !== i) })}
                  >
                    <Icon name="trash" size={16} />
                  </Button>
                </div>
              ))}
              <Button
                variant="soft"
                size="sm"
                icon="plus"
                onClick={() => setPf({ ...pf, allowances: [...pf.allowances, { label: "", amount: "" }] })}
              >
                Add an allowance
              </Button>
            </div>
            <div className="space-y-3 rounded-2xl bg-panel/50 p-3">
              <p className="field-label !mb-0">Bank account</p>
              {banks && banks.length ? (
                <Select
                  value={pf.bank.bankCode}
                  onChange={(v) =>
                    setPf({
                      ...pf,
                      bank: { ...pf.bank, bankCode: v, bankName: banks.find((b) => b.code === v)?.name || "" },
                    })
                  }
                  options={banks.map((b) => ({ value: b.code, label: b.name }))}
                  ariaLabel="Bank"
                  placeholder="Choose the bank"
                  searchable
                />
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <TextInput
                    aria-label="Bank name"
                    placeholder="Bank name"
                    value={pf.bank.bankName}
                    onChange={(e) => setPf({ ...pf, bank: { ...pf.bank, bankName: e.target.value } })}
                  />
                  <TextInput
                    aria-label="Bank code"
                    placeholder="Bank code"
                    value={pf.bank.bankCode}
                    onChange={(e) => setPf({ ...pf, bank: { ...pf.bank, bankCode: e.target.value } })}
                  />
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <TextInput
                  aria-label="Account number"
                  inputMode="numeric"
                  placeholder="10-digit account number"
                  value={pf.bank.accountNumber}
                  onChange={(e) =>
                    setPf({
                      ...pf,
                      bank: { ...pf.bank, accountNumber: e.target.value.replace(/\D/g, "").slice(0, 10) },
                    })
                  }
                />
              </div>
              <p className="text-sm text-muted">
                {paystack
                  ? "The bank confirms the name when you save."
                  : "The name is checked once Paystack is set up."}
              </p>
            </div>
            <Field label="Charge salary cost to">
              {(p) => (
                <Select
                  {...p}
                  value={pf.costDivision}
                  onChange={(v) => setPf({ ...pf, costDivision: v })}
                  ariaLabel="Division"
                  placeholder="Their own division"
                  options={[
                    { value: "", label: "Their own division (automatic)" },
                    ...divisions.map((d) => ({ value: d.slug, label: d.name })),
                    { value: "group", label: "Group head office" },
                  ]}
                />
              )}
            </Field>
            <Switch
              checked={pf.active}
              onChange={(v) => setPf({ ...pf, active: v })}
              label={pf.active ? "Included in pay runs" : "Not included in pay runs"}
            />
          </div>
        )}
      </Drawer>
    </div>
  );
}
