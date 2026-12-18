"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { naira } from "@/lib/format";
import { currentMonth } from "@/lib/core/metrics.js";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { Badge, Button, DataTable, EmptyState, Icon } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Select, Switch } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";
import { useAct } from "../useAct";

const RUN_TONE = {
  draft: "neutral",
  pending_approval: "warning",
  approved: "info",
  paying: "primary",
  paid: "success",
  cancelled: "danger",
};
export const RUN_LABEL = {
  draft: "Draft",
  pending_approval: "Awaiting approval",
  approved: "Approved",
  paying: "Paying",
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
    { busy, run } = useAct(),
    toast = useToast();
  const [tab, setTab] = useState("runs"),
    [nr, setNr] = useState(null),
    [pf, setPf] = useState(null),
    [banks, setBanks] = useState(null),
    [cfg, setCfg] = useState(() => ({
      ...config,
      deductions: config.deductions.map((d) => ({ ...d, value: String(d.value) })),
      taxBands: config.taxBands.map((b) => ({ upTo: b.upTo === null ? "" : String(b.upTo), rate: String(b.rate) })),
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
      basic: String(p.basic || ""),
      allowances: (p.allowances || []).map((a) => ({ ...a, amount: String(a.amount) })),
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
  const verify = async () => {
    try {
      const r = await post("/api/admin/payroll/verify", {
        accountNumber: pf.bank.accountNumber,
        bankCode: pf.bank.bankCode,
      });
      setPf({ ...pf, bank: { ...pf.bank, accountName: r.accountName } });
      toast.success(`Account name: ${r.accountName}`);
    } catch (e) {
      toast.error(e.message);
    }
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
    { id: "runs", label: "Pay runs" },
    ...(canPrepare ? [{ id: "profiles", label: "Staff pay profiles" }] : []),
    ...(canApprove ? [{ id: "rules", label: "Rules" }] : []),
  ];
  return (
    <div className="space-y-5">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "runs" && (
        <div className="space-y-4">
          {canPrepare && (
            <div className="flex justify-end">
              <Button icon="plus" size="sm" onClick={() => setNr({ month: currentMonth() })}>
                New pay run
              </Button>
            </div>
          )}
          <DataTable
            rows={runs}
            empty={
              <EmptyState icon="wallet" title="No pay runs yet">
                Set up staff pay profiles, then create the first run.
              </EmptyState>
            }
            columns={[
              {
                key: "label",
                label: "Run",
                render: (r) => (
                  <button type="button" className="underline" onClick={() => router.push(`/admin/payroll/${r.id}`)}>
                    {r.label}
                  </button>
                ),
              },
              { key: "count", label: "Staff" },
              { key: "gross", label: "Gross", render: (r) => naira(k(r.gross)) },
              { key: "net", label: "Net pay", render: (r) => naira(k(r.net)) },
              {
                key: "status",
                label: "Status",
                render: (r) => (
                  <Badge tone={RUN_TONE[r.status]} dot>
                    {RUN_LABEL[r.status]}
                  </Badge>
                ),
              },
            ]}
          />
        </div>
      )}
      {tab === "profiles" && (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Monthly basic pay, allowances and bank details for each person. Bank details are visible only to people who
            prepare payroll.
          </p>
          <ul className="grid gap-3 md:grid-cols-2">
            {staff.map((s) => (
              <li
                key={s.uid}
                className="flex items-center justify-between gap-3 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-line"
              >
                <div className="min-w-0">
                  <p className="truncate">{s.name}</p>
                  <p className="text-sm text-muted">
                    {s.profile?.basic ? `${naira(s.profile.basic)} basic` : "No pay profile"}
                    {s.profile?.bank?.accountNumber
                      ? ` · ${s.profile.bank.bankName || "Bank"} ••••${s.profile.bank.accountNumber.slice(-4)}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {s.profile?.active === false && <Badge>Inactive</Badge>}
                  <Button size="sm" variant="soft" onClick={() => startProfile(s)}>
                    {s.profile ? "Edit" : "Set up"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {tab === "rules" && (
        <div className="max-w-3xl space-y-5">
          <p className="rounded-2xl bg-warning-bg p-4 text-sm text-warning-fg">
            No tax or pension rates are built into the system. Your accountant should supply the current rules, and you
            should check a test run against their own figures before paying anyone.
          </p>
          <div className="space-y-3 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line">
            <h2 className="!text-xl">Deductions and employer contributions</h2>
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
                  <TextInput
                    aria-label="Value"
                    inputMode="decimal"
                    placeholder={d.kind === "percent" ? "%" : "₦"}
                    value={d.value}
                    onChange={(e) =>
                      setCfg({
                        ...cfg,
                        deductions: cfg.deductions.map((x, n) => (n === i ? { ...x, value: e.target.value } : x)),
                      })
                    }
                  />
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
          <div className="space-y-3 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line">
            <h2 className="!text-xl">Income tax bands</h2>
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
                <TextInput
                  aria-label="Up to (yearly ₦)"
                  inputMode="decimal"
                  placeholder="Up to (yearly ₦)"
                  value={b.upTo}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      taxBands: cfg.taxBands.map((x, n) => (n === i ? { ...x, upTo: e.target.value } : x)),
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
          <div className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line">
            <Field
              label="Approvals needed before a run can be paid"
              hint="The person who prepared a run can never approve it."
            >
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
        title="New pay run"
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
                  "Pay run created."
                );
                if (r?.id) router.push(`/admin/payroll/${r.id}`);
              }}
            >
              Create run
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
              Everyone with an active pay profile is added. You can adjust bonuses and deductions before submitting.
            </p>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!pf}
        onClose={() => setPf(null)}
        title={pf ? `Pay profile: ${pf.name}` : ""}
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
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="decimal"
                  value={pf.basic}
                  onChange={(e) => setPf({ ...pf, basic: e.target.value })}
                />
              )}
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
                  <TextInput
                    aria-label="Amount"
                    inputMode="decimal"
                    placeholder="₦"
                    value={a.amount}
                    onChange={(e) =>
                      setPf({
                        ...pf,
                        allowances: pf.allowances.map((x, n) => (n === i ? { ...x, amount: e.target.value } : x)),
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
                {paystack && (
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={verify}
                    disabled={pf.bank.accountNumber.length !== 10 || !pf.bank.bankCode}
                  >
                    Check account
                  </Button>
                )}
              </div>
              <TextInput
                aria-label="Account name"
                placeholder="Account name"
                value={pf.bank.accountName}
                onChange={(e) => setPf({ ...pf, bank: { ...pf.bank, accountName: e.target.value } })}
              />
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
