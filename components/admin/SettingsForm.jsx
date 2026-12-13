"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Field, TextInput, Textarea, TimePicker, Switch, Select } from "@/components/ui/forms";
import { useAct } from "./useAct";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const toT = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromT = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const lines = (t) => t.split("\n").map((x) => x.trim()).filter(Boolean);
const Section = ({ title, children }) => <section className="space-y-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line sm:p-7"><h2 className="!text-xl">{title}</h2>{children}</section>;

export default function SettingsForm({ settings, divisions, canEdit = true }) {
  const { busy, run } = useAct();
  const [s, setS] = useState({ ...settings, phonesT: (settings.phones || []).join("\n"), hoursT: (settings.hoursText || []).join("\n"), notifyT: (settings.notifyEmails || []).join("\n") });
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  const save = () => run(() => post("/api/admin/settings", {
    phones: lines(s.phonesT), email: s.email, address: s.address, whatsapp: s.whatsapp || "", hoursText: lines(s.hoursT), schedule: s.schedule,
    notifyEmails: lines(s.notifyT), divisionEmails: Object.fromEntries(Object.entries(s.divisionEmails || {}).filter(([, v]) => v)),
    quoteTier1Limit: Number(String(s.quoteTier1Limit).replace(/,/g, "")), allowSelfApproval: !!s.allowSelfApproval, donationsEnabled: !!s.donationsEnabled,
    responseTargetMinutes: Number(s.responseTargetMinutes), warnAfterMinutes: Number(s.warnAfterMinutes), social: s.social || {}, require2fa: s.require2fa || "off", modules: s.modules, vatRate: Number(s.vatRate) || 0, vatNumber: s.vatNumber || "", depositPercent: s.depositPercent === "" || s.depositPercent === null || s.depositPercent === undefined ? null : Number(s.depositPercent), bankDetails: (s.bankDetails || []).filter((b) => b.accountNumber), leaveTypes: (s.leaveTypes || []).map((t) => ({ id: t.id, label: t.label, daysPerYear: t.daysPerYear === "" || t.daysPerYear === null || t.daysPerYear === undefined ? null : Number(t.daysPerYear) })),
  }), "Settings saved.");
  return (
    <div className="max-w-3xl space-y-5">
      <Section title="Contact details">
        <Field label="Phone numbers (one per line)">{(p) => <Textarea {...p} rows={2} value={s.phonesT} onChange={(e) => set("phonesT", e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="WhatsApp number">{(p) => <TextInput {...p} value={s.whatsapp || ""} onChange={(e) => set("whatsapp", e.target.value)} />}</Field><Field label="Public email">{(p) => <TextInput {...p} type="email" value={s.email} onChange={(e) => set("email", e.target.value)} />}</Field></div>
        <Field label="Address">{(p) => <TextInput {...p} value={s.address} onChange={(e) => set("address", e.target.value)} />}</Field>
        <Field label="Working hours text shown on the site (one per line)">{(p) => <Textarea {...p} rows={2} value={s.hoursT} onChange={(e) => set("hoursT", e.target.value)} />}</Field>
      </Section>
      <Section title="Working schedule (West Africa Time)">
        <p className="text-sm text-muted">The response-time clock only runs during these hours.</p>
        <div className="space-y-3">{DAYS.map((d, i) => { const w = s.schedule?.[i]; return (
          <div key={d} className="grid items-center gap-3 sm:grid-cols-[130px_auto_1fr_1fr]"><span>{d}</span><Switch checked={!!w} onChange={(on) => set("schedule", { ...s.schedule, [i]: on ? [540, 1020] : null })} label={w ? "Open" : "Closed"} />
            {w ? <><TimePicker value={toT(w[0])} onChange={(t) => set("schedule", { ...s.schedule, [i]: [fromT(t), w[1]] })} /><TimePicker value={toT(w[1])} onChange={(t) => set("schedule", { ...s.schedule, [i]: [w[0], fromT(t)] })} /></> : <><span /><span /></>}</div>); })}</div>
      </Section>
      <Section title="Notifications and response targets">
        <Field label="Staff notification emails (one per line)">{(p) => <Textarea {...p} rows={2} value={s.notifyT} onChange={(e) => set("notifyT", e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">{divisions.map((d) => <Field key={d.slug} label={`${d.name} inbox (optional)`}>{(p) => <TextInput {...p} type="email" value={s.divisionEmails?.[d.slug] || ""} onChange={(e) => set("divisionEmails", { ...s.divisionEmails, [d.slug]: e.target.value })} />}</Field>)}</div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Reminder after (working minutes)">{(p) => <TextInput {...p} inputMode="numeric" value={s.warnAfterMinutes} onChange={(e) => set("warnAfterMinutes", e.target.value)} />}</Field><Field label="Response target (working minutes)">{(p) => <TextInput {...p} inputMode="numeric" value={s.responseTargetMinutes} onChange={(e) => set("responseTargetMinutes", e.target.value)} />}</Field></div>
      </Section>
      <Section title="Approvals and switches">
        <Field label="One-approval limit for quotes (₦)" hint="Quotes above this need two executive approvals.">{(p) => <TextInput {...p} inputMode="numeric" value={s.quoteTier1Limit} onChange={(e) => set("quoteTier1Limit", e.target.value)} />}</Field>
        <Switch checked={!!s.allowSelfApproval} onChange={(v) => set("allowSelfApproval", v)} label="Allow executives to approve quotes they created (above the limit)" />
        <Switch checked={!!s.donationsEnabled} onChange={(v) => set("donationsEnabled", v)} label="Online donations are open (turn on only after Paystack confirms)" />
      </Section>
      <Section title="Security">
        <Field label="Two-factor sign-in for staff" hint="People who must use it are asked to set it up the next time they sign in. Recovery codes protect against a lost phone.">{(p) => <Select {...p} value={s.require2fa || "off"} onChange={(v) => set("require2fa", v)} ariaLabel="Two-factor policy" options={[{ value: "off", label: "Optional (people choose)" }, { value: "executives", label: "Required for the CEO, CFO and Super Admin" }, { value: "all", label: "Required for all staff" }]} />}</Field>
      </Section>
      <Section title="Invoicing">
        <p className="text-sm text-muted">Your accountant should confirm VAT before you rely on it. Leave VAT at 0 if you do not charge it.</p>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="VAT rate (%)">{(p) => <TextInput {...p} inputMode="decimal" value={s.vatRate ?? 0} onChange={(e) => set("vatRate", e.target.value)} />}</Field><Field label="VAT number">{(p) => <TextInput {...p} value={s.vatNumber || ""} onChange={(e) => set("vatNumber", e.target.value)} />}</Field><Field label="Default deposit (%)" hint="Optional">{(p) => <TextInput {...p} inputMode="decimal" value={s.depositPercent ?? ""} onChange={(e) => set("depositPercent", e.target.value)} />}</Field></div>
        <p className="field-label !mb-0">Bank accounts shown on invoices</p>
        {(s.bankDetails || []).map((b, i) => (<div key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_160px_auto]"><TextInput aria-label="Bank" placeholder="Bank" value={b.bank} onChange={(e) => set("bankDetails", s.bankDetails.map((x, n) => (n === i ? { ...x, bank: e.target.value } : x)))} /><TextInput aria-label="Account name" placeholder="Account name" value={b.accountName} onChange={(e) => set("bankDetails", s.bankDetails.map((x, n) => (n === i ? { ...x, accountName: e.target.value } : x)))} /><TextInput aria-label="Account number" inputMode="numeric" placeholder="Account number" value={b.accountNumber} onChange={(e) => set("bankDetails", s.bankDetails.map((x, n) => (n === i ? { ...x, accountNumber: e.target.value } : x)))} /><Button variant="ghost" size="sm" onClick={() => set("bankDetails", s.bankDetails.filter((_, n) => n !== i))}>Remove</Button></div>))}
        {(s.bankDetails || []).length < 5 && <Button variant="soft" size="sm" onClick={() => set("bankDetails", [...(s.bankDetails || []), { bank: "", accountName: "", accountNumber: "" }])}>Add a bank account</Button>}
      </Section>
      <Section title="Leave types">
        <p className="text-sm text-muted">Days per year is optional. Leave it empty to record leave without a balance.</p>
        {(s.leaveTypes || []).map((t, i) => (<div key={t.id} className="grid gap-3 sm:grid-cols-[1fr_160px_auto]"><TextInput aria-label="Leave type" value={t.label} onChange={(e) => set("leaveTypes", s.leaveTypes.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))} /><TextInput aria-label="Days per year" inputMode="numeric" placeholder="Days per year" value={t.daysPerYear ?? ""} onChange={(e) => set("leaveTypes", s.leaveTypes.map((x, n) => (n === i ? { ...x, daysPerYear: e.target.value } : x)))} /><Button variant="ghost" size="sm" onClick={() => set("leaveTypes", s.leaveTypes.filter((_, n) => n !== i))}>Remove</Button></div>))}
        <Button variant="soft" size="sm" onClick={() => set("leaveTypes", [...(s.leaveTypes || []), { id: `type-${Date.now().toString(36)}`, label: "", daysPerYear: null }])}>Add a leave type</Button>
      </Section>
      <Section title="Modules">
        <p className="text-sm text-muted">Turn a module off to hide it from everyone without losing its data.</p>
        {[["tasks", "Tasks and checklists"], ["targets", "Targets and KPIs"], ["reports", "Monthly division reports"], ["marketing", "Marketing hub"], ["expenses", "Expenses and budgets"], ["inventory", "Stock and suppliers"], ["people", "Staff directory and leave"], ["recruitment", "Recruitment and careers page"], ["finance", "Invoices, ledger and reports"], ["payroll", "Payroll and payslips"]].map(([k, l]) => <Switch key={k} checked={s.modules?.[k] !== false} onChange={(v) => set("modules", { ...s.modules, [k]: v })} label={l} />)}
      </Section>
      {canEdit && <Button size="lg" loading={busy} onClick={save}>Save settings</Button>}
    </div>
  );
}
