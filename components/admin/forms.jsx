"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { REQUEST_STATUS, ORDER_STATUS, ORDER_FLOW, QUOTE_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { naira } from "@/lib/format";
import { Button, Badge, Icon } from "@/components/ui/core";
import { Field, TextInput, Textarea, Select, DatePicker, Switch, Checkbox, FileDropzone } from "@/components/ui/forms";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "./useAct";
import { Modal } from "@/components/ui/overlay";
import { price as priceJob, quoteLines, overrideNeeded, pricingRules as pricingRulesOf } from "@/lib/core/pricing.js";
import PriceCalculator from "./pricing/PriceCalculator";

const opts = (obj) => Object.entries(obj).map(([value, label]) => ({ value, label }));
const card = "space-y-4 rounded-card bg-card p-5 shadow-sm";

export function RequestActions({ id, status, assignedTo, staffList, chat = true, title = "Handle this request" }) {
  const { busy, run } = useAct();
  const [a, setA] = useState(assignedTo || ""),
    [s, setS] = useState(status),
    [note, setNote] = useState(""),
    [body, setBody] = useState("");
  const call = (b, m) => run(() => post(`/api/admin/requests/${id}`, b), m);
  return (
    <div className={card}>
      <h3 className="!text-lg">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Assigned to">
          {(p) => (
            <Select
              {...p}
              value={a}
              onChange={setA}
              options={[{ value: "", label: "Unassigned" }, ...staffList.map((u) => ({ value: u.uid, label: u.name }))]}
              ariaLabel="Assign to"
              searchable={staffList.length > 6}
            />
          )}
        </Field>
        <Button
          size="sm"
          variant="soft"
          disabled={busy}
          onClick={() => call({ action: "assign", uid: a }, "Assignment saved.")}
        >
          Assign
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Status">
          {(p) => <Select {...p} value={s} onChange={setS} options={opts(REQUEST_STATUS)} ariaLabel="Status" />}
        </Field>
        <Field label="Note (optional)">
          {(p) => <TextInput {...p} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <Button
          size="sm"
          variant="soft"
          disabled={busy}
          onClick={() => call({ action: "status", status: s, note }, "Status updated.")}
        >
          Update
        </Button>
      </div>
      {chat && (
        <>
          <Field label="Message or note">
            {(p) => (
              <Textarea
                {...p}
                rows={3}
                value={body}
                placeholder="Write to the customer, or leave an internal note…"
                onChange={(e) => setBody(e.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              size="sm"
              icon="mail"
              disabled={busy || !body.trim()}
              onClick={async () => {
                if (await call({ action: "message", body }, "Sent to the customer.")) setBody("");
              }}
            >
              Send to customer
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !body.trim()}
              onClick={async () => {
                if (await call({ action: "note", body }, "Internal note saved.")) setBody("");
              }}
            >
              Save as internal note
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** Attach files to a job. mode "proof": shared with the client as a proof (then press Send proof). */
export function StaffUpload({ requestId, mode = "file", onDone }) {
  const { busy, run } = useAct();
  const [vis, setVis] = useState("customer"),
    [proof, setProof] = useState(mode === "proof"),
    [pct, setPct] = useState(0);
  async function take(files) {
    for (const file of files)
      await run(async () => {
        const r = await uploadTo("staff/{uid}", file, setPct);
        await post("/api/admin/files", {
          requestId,
          path: r.path,
          name: file.name,
          visibility: proof ? "customer" : vis,
          kind: proof ? "proof" : "file",
        });
      }, "File attached.");
    setPct(0);
    onDone?.();
  }
  if (mode === "proof")
    return (
      <div className="space-y-2">
        <FileDropzone
          onFiles={take}
          disabled={busy}
          label="Drop the proof or tap to choose"
          hint="It is shared with the client as a proof"
        />
        {pct > 0 && <p className="text-sm text-muted">Uploading {pct}%</p>}
      </div>
    );
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <Field label="Who can see it?">
          {(p) => (
            <Select
              {...p}
              value={vis}
              onChange={setVis}
              ariaLabel="Visibility"
              options={[
                { value: "customer", label: "Customer can see it" },
                { value: "internal", label: "Internal only" },
              ]}
            />
          )}
        </Field>
        <Checkbox checked={proof} onChange={setProof} label="This is a proof for approval" />
      </div>
      <FileDropzone
        onFiles={take}
        disabled={busy}
        label="Drop a file or tap to choose"
        hint="Proofs, deliverables or internal documents"
      />
      {pct > 0 && <p className="text-sm text-muted">Uploading {pct}%</p>}
    </div>
  );
}

const emptyLine = { description: "", qty: "1", unitPrice: "0" };
/** What the line's price asks for: a director below the list price, both directors and a reason below the lowest. */
const lineNeed = (l) => overrideNeeded({ ...l, unitPrice: num(l.unitPrice) });
const num = (v) => Number(String(v).replace(/,/g, "")) || 0;
export function QuoteEditor({
  requestId,
  quotes,
  hasOrder,
  canCreate = true,
  isDirector = false,
  priceList = [],
  pricingRules = {},
}) {
  const { busy, run, router } = useAct(),
    dialogs = useDialogs();
  const [qid, setQid] = useState(null),
    [lines, setLines] = useState([{ ...emptyLine }]),
    [notes, setNotes] = useState(""),
    [days, setDays] = useState(String(pricingRulesOf(pricingRules).quoteValidDays)),
    [reason, setReason] = useState(""),
    [pick, setPick] = useState(null);
  const pickItem = pick ? priceList.find((x) => x.id === pick.id) : null;
  const total = lines.reduce((s, l) => s + num(l.qty) * num(l.unitPrice), 0);
  const load = (q) => {
    setQid(q.id);
    setLines(q.items.map((i) => ({ ...i, qty: String(i.qty), unitPrice: String(i.unitPrice) })));
    setNotes(q.notes || "");
    setReason(q.overrideReason || "");
    setDays(String(q.validDays || pricingRulesOf(pricingRules).quoteValidDays));
  };
  const body = () => ({
    requestId,
    quoteId: qid || undefined,
    items: lines.map((l) => ({
      description: l.description,
      qty: num(l.qty),
      unitPrice: num(l.unitPrice),
      ...(l.priceItemId ? { priceItemId: l.priceItemId, options: l.options || [], urgent: !!l.urgent } : {}),
      ...(l.kind === "design" ? { kind: "design" } : {}),
    })),
    notes,
    overrideReason: reason,
    validDays: Math.max(1, Math.round(num(days)) || pricingRulesOf(pricingRules).quoteValidDays),
  });
  const setL = (i, k, v) => setLines((p) => p.map((l, n) => (n === i ? { ...l, [k]: v } : l)));
  const reset = () => {
    setQid(null);
    setLines([{ ...emptyLine }]);
    setNotes("");
    setReason("");
  };
  const needs = lines.map(lineNeed),
    belowFloor = needs.includes("both");
  return (
    <div className="space-y-4">
      {quotes.map((q) => {
        const got = (q.approvals || []).length,
          pending = ["draft", "pending_approval"].includes(q.status);
        return (
          <div key={q.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg">
                Quote v{q.version} · {naira(q.total)}
              </p>
              <Badge tone={statusTone("quote", q.status)}>
                {q.status === "pending_approval" ? "Waiting for a director" : QUOTE_STATUS[q.status]}
              </Badge>
            </div>
            <p className="text-sm text-muted">
              By {q.createdByName}
              {got ? ` · approved by ${q.approvals.map((a) => a.name).join(", ")}` : ""}
              {q.status === "sent" ? " · waiting for the client to accept" : ""}
            </p>
            {q.overrideNeed && q.overrideNeed !== "none" && (
              <p className="text-sm text-warning-fg">
                {q.overrideNeed === "both"
                  ? `Below the lowest price: needs both directors. Reason: ${q.overrideReason || "none given"}`
                  : "Below the list price: needs a director."}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {pending && canCreate && (
                <Button size="sm" variant="soft" onClick={() => load(q)}>
                  Edit
                </Button>
              )}
              {q.status === "draft" && canCreate && (
                <Button
                  size="sm"
                  icon="mail"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        post("/api/admin/quotes", {
                          action: "send",
                          requestId,
                          quoteId: q.id,
                          items: q.items,
                          notes: q.notes || "",
                          overrideReason: q.overrideReason || "",
                          validDays: q.validDays,
                        }),
                      "Quote sent to the client."
                    )
                  }
                >
                  Send to client
                </Button>
              )}
              {q.status === "pending_approval" && isDirector && (
                <Button
                  size="sm"
                  icon="check"
                  disabled={busy}
                  onClick={() =>
                    run(() => post("/api/admin/quotes", { action: "approve_send", quoteId: q.id }), "Approved.")
                  }
                >
                  Approve price and send
                </Button>
              )}
              {q.status === "sent" && canCreate && (
                <Button
                  size="sm"
                  variant="soft"
                  disabled={busy}
                  onClick={async () => {
                    const n = await dialogs.prompt({
                      title: "The client said yes",
                      label: "How did the client accept? (The bill is sent to them at once.)",
                      placeholder: "Phone call, WhatsApp, in person…",
                      confirmLabel: "Mark accepted",
                    });
                    if (n !== null)
                      run(
                        () => post("/api/admin/quotes", { action: "mark_accepted", quoteId: q.id, note: n }),
                        "Marked as accepted."
                      );
                  }}
                >
                  Mark accepted (offline)
                </Button>
              )}
              {q.status === "accepted" && !hasOrder && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    const r = await run(() => post("/api/admin/orders", { quoteId: q.id }), "Order created.");
                    if (r?.id) router.push(`/admin/orders/${r.id}`);
                  }}
                >
                  Create order
                </Button>
              )}
            </div>
          </div>
        );
      })}
      {canCreate && (
        <div className={card}>
          <h3 className="!text-lg">{qid ? "Edit draft" : "New quote"}</h3>
          <div className="space-y-3">
            {lines.map((l, i) => (
              <div key={i} className="grid gap-2 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[1fr_90px_140px_auto]">
                <TextInput
                  aria-label="Description"
                  placeholder="Description"
                  value={l.description}
                  onChange={(e) => setL(i, "description", e.target.value)}
                />
                <TextInput
                  aria-label="Quantity"
                  inputMode="decimal"
                  placeholder="Qty"
                  value={l.qty}
                  onChange={(e) => setL(i, "qty", e.target.value)}
                />
                <TextInput
                  aria-label="Unit price"
                  inputMode="decimal"
                  placeholder="Unit price ₦"
                  value={l.unitPrice}
                  onChange={(e) => setL(i, "unitPrice", e.target.value)}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Remove line"
                  disabled={lines.length === 1}
                  onClick={() => setLines((p) => p.filter((_, n) => n !== i))}
                >
                  <Icon name="trash" size={16} />
                </Button>
                {needs[i] !== "none" && (
                  <p className="text-xs text-warning-fg sm:col-span-4">
                    {needs[i] === "both"
                      ? `Below the lowest price (${naira(l.floorUnitPrice)} each): both directors must approve, with a reason.`
                      : `Below the list price (${naira(l.listUnitPrice)} each): a director must approve.`}
                  </p>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {priceList.length > 0 && (
              <Button
                size="sm"
                icon="coins"
                onClick={() => setPick({ id: "", qty: "", opts: [], extra: { urgent: false, design: "" } })}
              >
                Price from list
              </Button>
            )}
            <Button size="sm" variant="soft" icon="plus" onClick={() => setLines((p) => [...p, { ...emptyLine }])}>
              Add a line
            </Button>
          </div>
          <Modal
            open={!!pick}
            onClose={() => setPick(null)}
            title="Price from list"
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setPick(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={!pickItem || !(Number(pick?.qty) > 0)}
                  onClick={() => {
                    const ls = quoteLines(
                      pickItem,
                      priceJob(pickItem, pick.qty, {
                        options: pick.opts,
                        rules: pricingRules,
                        urgent: pick.extra.urgent,
                        design: num(pick.extra.design),
                      })
                    ).map((l, k) => ({
                      ...l,
                      qty: String(l.qty),
                      unitPrice: String(l.unitPrice),
                      ...(k === 0
                        ? { priceItemId: pickItem.id, options: pick.opts, urgent: pick.extra.urgent }
                        : { kind: "design" }),
                    }));
                    setLines((p) => (p.length === 1 && !p[0].description && !num(p[0].unitPrice) ? ls : [...p, ...ls]));
                    setPick(null);
                  }}
                >
                  Add to quote
                </Button>
              </div>
            }
          >
            {pick && (
              <div className="space-y-4">
                <Field label="Product">
                  {(a) => (
                    <Select
                      {...a}
                      value={pick.id}
                      onChange={(v) => {
                        const it = priceList.find((x) => x.id === v);
                        setPick({ ...pick, id: v, qty: String(Math.max(it?.minQty || 0, 1)), opts: [] });
                      }}
                      options={priceList.map((x) => ({ value: x.id, label: x.name }))}
                      ariaLabel="Product"
                      searchable
                    />
                  )}
                </Field>
                {pickItem && (
                  <PriceCalculator
                    item={pickItem}
                    qty={pick.qty}
                    setQty={(v) => setPick({ ...pick, qty: v })}
                    chosen={pick.opts}
                    setChosen={(v) => setPick({ ...pick, opts: v })}
                    rules={pricingRules}
                    extra={pick.extra}
                    setExtra={(v) => setPick({ ...pick, extra: v })}
                  />
                )}
              </div>
            )}
          </Modal>
          {belowFloor && (
            <Field
              label="Why is this below the lowest price?"
              hint="Both directors see this when they approve. It is kept with the quote."
            >
              {(p) => <Textarea {...p} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}
            </Field>
          )}
          <Field label="Notes for the customer">
            {(p) => (
              <Textarea
                {...p}
                rows={2}
                placeholder="Payment terms, delivery, anything to confirm…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Field label="Valid for (days)" className="w-32">
              {(p) => <TextInput {...p} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />}
            </Field>
            <p className="text-xl">Total {naira(total)}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              size="sm"
              variant="soft"
              disabled={busy}
              onClick={async () => {
                if (await run(() => post("/api/admin/quotes", { action: "save", ...body() }), "Draft saved.")) reset();
              }}
            >
              Save draft
            </Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={async () => {
                if (
                  await run(() => post("/api/admin/quotes", { action: "send", ...body() }), "Quote sent to the client.")
                )
                  reset();
              }}
            >
              Send to client
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function OrderActions({ order, canPay }) {
  const { busy, run } = useAct();
  const flow = ORDER_FLOW[order.division] || ORDER_FLOW.core,
    all = [...new Set([...flow, "on_hold", "cancelled"])];
  const [s, setS] = useState(order.status),
    [note, setNote] = useState(""),
    [notify, setNotify] = useState(true);
  const [p, setP] = useState({ amount: "", method: "transfer", reference: "" });
  const [d, setD] = useState({
    dueDate: order.dueDate || "",
    method: order.delivery?.method || "delivery",
    address: order.delivery?.address || "",
  });
  const call = (b, m) => run(() => post(`/api/admin/orders/${order.id}`, b), m);
  return (
    <div className="space-y-5">
      <div className={card}>
        <h3 className="!text-lg">Update status</h3>
        <Field label="Status">
          {(x) => (
            <Select
              {...x}
              value={s}
              onChange={setS}
              options={all.map((k) => ({ value: k, label: ORDER_STATUS[k] }))}
              ariaLabel="Order status"
            />
          )}
        </Field>
        <Field label="Note shown to the customer">
          {(x) => <TextInput {...x} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <Switch checked={notify} onChange={setNotify} label="Email the customer about this change" />
        <Button
          size="sm"
          disabled={busy}
          onClick={() => call({ action: "status", status: s, note, notify }, "Status updated.")}
        >
          Update status
        </Button>
      </div>
      <div className={card}>
        <h3 className="!text-lg">Delivery and timing</h3>
        <Field label="Due date">
          {(x) => <DatePicker {...x} value={d.dueDate} onChange={(v) => setD({ ...d, dueDate: v })} />}
        </Field>
        <Field label="Method">
          {(x) => (
            <Select
              {...x}
              value={d.method}
              onChange={(v) => setD({ ...d, method: v })}
              ariaLabel="Method"
              options={[
                { value: "delivery", label: "Delivery" },
                { value: "collection", label: "Collection from Kaduna" },
              ]}
            />
          )}
        </Field>
        <Field label="Delivery address or city">
          {(x) => <TextInput {...x} value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} />}
        </Field>
        <Button size="sm" variant="soft" disabled={busy} onClick={() => call({ action: "details", ...d }, "Saved.")}>
          Save
        </Button>
      </div>
      {canPay && (
        <div className={card}>
          <h3 className="!text-lg">Record a payment</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (₦)">
              {(x) => (
                <TextInput
                  {...x}
                  inputMode="decimal"
                  value={p.amount}
                  onChange={(e) => setP({ ...p, amount: e.target.value })}
                />
              )}
            </Field>
            <Field label="Paid into">
              {(x) => (
                <Select
                  {...x}
                  value={p.method}
                  onChange={(v) => setP({ ...p, method: v })}
                  ariaLabel="Paid into"
                  options={[
                    { value: "transfer", label: "Moniepoint" },
                    { value: "jaiz", label: "Jaiz" },
                    { value: "cash", label: "Cash" },
                  ]}
                />
              )}
            </Field>
          </div>
          <Field label={p.method === "cash" ? "Note (optional)" : "Bank reference"} required={p.method !== "cash"}>
            {(x) => (
              <TextInput {...x} value={p.reference} onChange={(e) => setP({ ...p, reference: e.target.value })} />
            )}
          </Field>
          <Button
            size="sm"
            disabled={busy || !num(p.amount) || (p.method !== "cash" && !p.reference.trim())}
            onClick={async () => {
              if (
                await call(
                  { action: "payment", amount: num(p.amount), method: p.method, reference: p.reference },
                  "Payment recorded."
                )
              )
                setP({ ...p, amount: "", reference: "" });
            }}
          >
            Record payment
          </Button>
        </div>
      )}
    </div>
  );
}
