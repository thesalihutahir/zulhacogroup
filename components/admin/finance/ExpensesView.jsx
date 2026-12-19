"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { EXPENSE_CATEGORIES, EXPENSE_STATUS, AID_FUNDS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Field, TextInput, Select, DatePicker, SearchInput } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

const tone = { pending: "warning", approved: "info", rejected: "danger", paid: "success" };
const num = (v) => Number(String(v).replace(/,/g, "")) || 0;

export default function ExpensesView({ rows, divisions, me, canApprove, canPay, canSubmitIn }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [tab, setTab] = useState(canApprove ? "pending" : "mine"),
    [q, setQ] = useState(""),
    [form, setForm] = useState(null),
    [pay, setPay] = useState(null);
  const list = useMemo(
    () =>
      rows.filter(
        (r) =>
          (tab === "all" || (tab === "mine" ? r.submittedBy === me : r.status === tab)) &&
          (!q || `${r.description} ${r.vendor} ${r.submittedByName}`.toLowerCase().includes(q.toLowerCase()))
      ),
    [rows, tab, q, me]
  );
  const tabs = [
    ...(canApprove
      ? [
          { id: "pending", label: "To approve", badge: rows.filter((r) => r.status === "pending").length || null },
          { id: "approved", label: "To pay" },
        ]
      : []),
    { id: "mine", label: "Mine" },
    { id: "all", label: "All" },
  ];
  const decide = async (r, action) => {
    const note =
      action === "reject"
        ? await dialogs.prompt({
            title: "Reject this expense?",
            label: "Reason (shown to the requester)",
            confirmLabel: "Reject",
            multiline: true,
          })
        : "";
    if (note === null) return;
    run(
      () => post("/api/admin/expenses", { action, id: r.id, note }),
      action === "approve" ? "Expense approved." : "Expense rejected."
    );
  };
  const columns = [
    {
      key: "description",
      label: "Expense",
      render: (r) => (
        <span>
          {r.description}
          <span className="block text-xs text-muted">
            {r.category}
            {r.vendor ? ` · ${r.vendor}` : ""}
          </span>
        </span>
      ),
    },
    { key: "divisionLabel", label: "Division" },
    { key: "amount", label: "Amount", render: (r) => naira(r.amount) },
    {
      key: "submittedByName",
      label: "Requested by",
      render: (r) => (
        <span>
          {r.submittedByName}
          <span className="block text-xs text-muted">{fmtDate(r.createdMs)}</span>
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <span>
          <Badge tone={tone[r.status]} dot>
            {EXPENSE_STATUS[r.status]}
          </Badge>
          {r.needs && <span className="mt-1 block max-w-[16rem] text-xs text-muted">{r.needs}</span>}
        </span>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (r) => (
        <span className="flex flex-wrap gap-2">
          {canApprove && r.status === "pending" && (
            <>
              <Button size="sm" disabled={busy} onClick={() => decide(r, "approve")}>
                Approve
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => decide(r, "reject")}>
                Reject
              </Button>
            </>
          )}
          {canPay && r.status === "approved" && (
            <Button size="sm" variant="soft" onClick={() => setPay({ r, method: "transfer", reference: "" })}>
              Mark paid
            </Button>
          )}
          {r.submittedBy === me && r.status === "pending" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                run(() => post("/api/admin/expenses", { action: "delete", id: r.id }), "Request withdrawn.")
              }
            >
              Withdraw
            </Button>
          )}
        </span>
      ),
    },
  ];
  const f = form || {},
    set = (patch) => setForm({ ...f, ...patch });
  const save = async () => {
    if (
      await run(
        () =>
          post("/api/admin/expenses", {
            action: "submit",
            expense: {
              division: f.division,
              category: f.category,
              description: f.description,
              amount: num(f.amount),
              vendor: f.vendor || "",
              fund: f.division === "aid" ? f.fund || "General" : null,
              neededBy: f.neededBy || null,
            },
          }),
        "Expense submitted."
      )
    )
      setForm(null);
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={tabs} value={tab} onChange={setTab} className="flex-1" />
        <Button
          icon="plus"
          size="sm"
          onClick={() =>
            setForm({
              division: divisions[0]?.slug || "group",
              category: EXPENSE_CATEGORIES[0],
              description: "",
              amount: "",
              vendor: "",
              neededBy: "",
            })
          }
        >
          New expense
        </Button>
      </div>
      <SearchInput value={q} onChange={setQ} placeholder="Search expenses…" />
      <DataTable columns={columns} rows={list} empty={<EmptyState icon="receipt" title="No expenses here" />} />
      <Drawer
        open={!!form}
        onClose={() => setForm(null)}
        title="Request an expense"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} disabled={!f.description || num(f.amount) <= 0} onClick={save}>
              Submit
            </Button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <Field label="Division">
              {(p) => (
                <Select
                  {...p}
                  value={f.division}
                  onChange={(v) => set({ division: v })}
                  ariaLabel="Division"
                  options={divisions.map((d) => ({ value: d.slug, label: d.name }))}
                />
              )}
            </Field>
            <Field label="Category">
              {(p) => (
                <Select
                  {...p}
                  value={f.category}
                  onChange={(v) => set({ category: v })}
                  ariaLabel="Category"
                  options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              )}
            </Field>
            <Field label="What is it for?" required>
              {(p) => <TextInput {...p} value={f.description} onChange={(e) => set({ description: e.target.value })} />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount (₦)" required>
                {(p) => (
                  <TextInput
                    {...p}
                    inputMode="decimal"
                    value={f.amount}
                    onChange={(e) => set({ amount: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Needed by">
                {(p) => <DatePicker {...p} value={f.neededBy} onChange={(v) => set({ neededBy: v })} />}
              </Field>
            </div>
            {f.division === "aid" && (
              <Field label="Charge to fund">
                {(p) => (
                  <Select
                    {...p}
                    value={f.fund || "General"}
                    onChange={(v) => set({ fund: v })}
                    ariaLabel="Fund"
                    options={AID_FUNDS.map((x) => ({ value: x, label: x }))}
                  />
                )}
              </Field>
            )}
            <Field label="Vendor or supplier">
              {(p) => <TextInput {...p} value={f.vendor} onChange={(e) => set({ vendor: e.target.value })} />}
            </Field>
          </div>
        )}
      </Drawer>
      <Modal
        open={!!pay}
        onClose={() => setPay(null)}
        title="Record payment"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPay(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (
                  await run(
                    () =>
                      post("/api/admin/expenses", {
                        action: "paid",
                        id: pay.r.id,
                        method: pay.method,
                        reference: pay.reference,
                      }),
                    "Marked as paid."
                  )
                )
                  setPay(null);
              }}
            >
              Mark paid
            </Button>
          </>
        }
      >
        {pay && (
          <div className="space-y-4">
            <p>
              {naira(pay.r.amount)} for {pay.r.description}
            </p>
            <Field label="Method">
              {(p) => (
                <Select
                  {...p}
                  value={pay.method}
                  onChange={(v) => setPay({ ...pay, method: v })}
                  ariaLabel="Method"
                  options={[
                    { value: "transfer", label: "Bank transfer" },
                    { value: "cash", label: "Cash" },
                    { value: "petty", label: "Petty cash" },
                    { value: "other", label: "Other" },
                  ]}
                />
              )}
            </Field>
            <Field label="Reference (optional)">
              {(p) => (
                <TextInput
                  {...p}
                  value={pay.reference}
                  onChange={(e) => setPay({ ...pay, reference: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
