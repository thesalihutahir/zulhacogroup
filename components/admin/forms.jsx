"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { REQUEST_STATUS, ORDER_STATUS, ORDER_FLOW, QUOTE_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { naira, plainMoney } from "@/lib/format";
import { Button, Badge, Icon } from "@/components/ui/core";
import { Field, TextInput, Textarea, Select, DatePicker, Switch, Checkbox, FileDropzone } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "./useAct";
import { DeclinePrice } from "./ApproveQuote";
import { Modal } from "@/components/ui/overlay";
import { Lines } from "./jobs/parts";
import {
  price as priceJob,
  quoteLines,
  overrideNeeded,
  depositDue,
  pricingRules as pricingRulesOf,
  smallest,
} from "@/lib/core/pricing.js";
import { blankCheck, PriceAsk, SizeFields, sizeOf } from "./pricing/PriceCheck";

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

const emptyLine = { description: "", qty: "1", unitPrice: "" };
/** "300 wedding cards" → 300 of "wedding cards". */
const firstLine = (what) => {
  const m = /^([\d,]+)\s+(.+)$/.exec(what.trim());
  return m ? { ...emptyLine, qty: m[1].replace(/,/g, ""), description: m[2] } : { ...emptyLine, description: what };
};
/** A line worked out already, ready to change. */
const typedLine = (l) => ({ ...l, qty: String(l.qty), unitPrice: plainMoney(l.unitPrice || "") });
/** "With Foil paper, urgent (under 48 hours)": what a line's price counts besides the item itself. */
const withExtras = (l, list) => {
  const own = list.find((x) => x.id === l.priceItemId)?.options || [],
    all = [...(l.options || []).map((i) => own[i]?.label), l.urgent && "urgent (under 48 hours)"].filter(Boolean);
  return l.priceItemId && all.length ? `With ${all.join(", ")}` : undefined;
};
/** How many to start with: the smallest order, or one when it is sold by size. */
const firstQty = (item) => String(item && item.sold !== "size" ? smallest(item) : 1);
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
  what = "",
  asked = null,
}) {
  const { busy, run, router } = useAct(),
    dialogs = useDialogs();
  const [qid, setQid] = useState(null),
    [lines, setLines] = useState([asked ? typedLine(asked) : quotes.length ? { ...emptyLine } : firstLine(what)]),
    [notes, setNotes] = useState(""),
    [days, setDays] = useState(String(pricingRulesOf(pricingRules).quoteValidDays)),
    [reason, setReason] = useState(""),
    [pick, setPick] = useState(null),
    [more, setMore] = useState(false);
  const rules = pricingRulesOf(pricingRules);
  /** An item from the price list, with this line's number, size and extras: the list price fills itself in. */
  const listed = (l, id, change = {}) => {
    const item = priceList.find((x) => x.id === id),
      x = { ...l, ...change };
    if (!item) return x;
    const same = l.priceItemId === id,
      extra = { options: same ? x.options || [] : [], urgent: same && !!x.urgent, size: x.size };
    const [q] = quoteLines(item, priceJob(item, num(x.qty), { ...extra, rules: pricingRules }));
    return { ...q, ...extra, qty: x.qty, unitPrice: plainMoney(q.unitPrice || ""), priceItemId: id };
  };
  const pickItem = pick ? priceList.find((x) => x.id === pick.id) : null,
    pickPrice = pickItem && priceJob(pickItem, pick.qty, { ...pick, design: num(pick.design), rules: pricingRules });
  const total = lines.reduce((s, l) => s + num(l.qty) * num(l.unitPrice), 0);
  const load = (q) => {
    setQid(q.id);
    setLines(q.items.map(typedLine));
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
      ...(l.priceItemId && sizeOf(l.size) ? { size: sizeOf(l.size) } : {}),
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
              <p className="text-lg">{naira(q.total)}</p>
              <Badge tone={statusTone("quote", q.status)}>
                {q.status === "pending_approval" ? "Waiting for a director" : QUOTE_STATUS[q.status]}
              </Badge>
            </div>
            <p className="text-sm text-muted">
              By {q.createdByName}
              {got ? `. Approved by ${q.approvals.map((a) => a.name).join(", ")}` : ""}
              {q.status === "sent" ? ". Waiting for the customer to accept" : ""}
            </p>
            {q.status === "draft" && q.declined && (
              <p className="rounded-row bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                {q.declined.by} did not approve this price: {q.declined.reason}
              </p>
            )}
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
                <>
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
                  <DeclinePrice id={q.id} quoteRef={q.ref} />
                </>
              )}
              {q.status === "accepted" && !hasOrder && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    const r = await run(() => post("/api/admin/orders", { quoteId: q.id }), "Order created.");
                    if (r?.id) router.push(`/admin/jobs/${requestId}`);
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
        <div className="soft-fields space-y-3.5 rounded-card bg-card p-[18px] shadow-sm lg:p-6">
          {(qid || quotes.length > 0) && <h3 className="!text-[15px]">{qid ? "Edit the price" : "New price"}</h3>}
          {lines.map((l, i) => (
            <div key={i} className={`space-y-3.5 ${i ? "border-t border-line pt-3.5" : ""}`}>
              {priceList.length > 0 && l.kind !== "design" && (
                <Field label={i ? "Next item" : "Item"} hint={withExtras(l, priceList)}>
                  {(p) => (
                    <Select
                      {...p}
                      value={l.priceItemId || "other"}
                      onChange={(id) =>
                        setLines((all) =>
                          all.map((x, n) =>
                            n !== i
                              ? x
                              : id === "other"
                                ? { ...emptyLine, qty: x.qty, description: x.priceItemId ? "" : x.description }
                                : listed(x, id, {
                                    qty: num(x.qty) > 1 ? x.qty : firstQty(priceList.find((y) => y.id === id)),
                                  })
                          )
                        )
                      }
                      ariaLabel="Item"
                      searchable={priceList.length > 6}
                      options={[
                        ...priceList.map((x) => ({ value: x.id, label: x.name })),
                        { value: "other", label: "Something else", hint: "Type it and give the price" },
                      ]}
                    />
                  )}
                </Field>
              )}
              {(!l.priceItemId || l.kind === "design") && (
                <Field label={priceList.length ? "Describe it" : i ? "Next item" : "Item"}>
                  {(p) => (
                    <TextInput {...p} value={l.description} onChange={(e) => setL(i, "description", e.target.value)} />
                  )}
                </Field>
              )}
              {priceList.find((x) => x.id === l.priceItemId)?.sold === "size" && (
                <SizeFields
                  value={l.size}
                  onChange={(size) =>
                    setLines((all) => all.map((x, n) => (n === i ? listed(x, x.priceItemId, { size }) : x)))
                  }
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="How many?">
                  {(p) => (
                    <TextInput
                      {...p}
                      inputMode="decimal"
                      value={l.qty}
                      onChange={(e) => {
                        const qty = e.target.value.replace(/[^\d.]/g, "");
                        setLines((all) =>
                          all.map((x, n) =>
                            n !== i ? x : x.priceItemId ? listed(x, x.priceItemId, { qty }) : { ...x, qty }
                          )
                        );
                      }}
                    />
                  )}
                </Field>
                <Field label="Price each (₦)">
                  {(p) => (
                    <MoneyInput
                      {...p}
                      placeholder="0"
                      value={l.unitPrice}
                      onChange={(typed) => setL(i, "unitPrice", typed)}
                    />
                  )}
                </Field>
              </div>
              {needs[i] !== "none" && (
                <p className="text-sm text-warning-fg">
                  {needs[i] === "both"
                    ? `Below the lowest price (${naira(l.floorUnitPrice)} each): both directors must approve, with a reason.`
                    : `Below the list price (${naira(l.listUnitPrice)} each): a director must approve.`}
                </p>
              )}
              {lines.length > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon="trash"
                  onClick={() => setLines((p) => p.filter((_, n) => n !== i))}
                >
                  Remove this item
                </Button>
              )}
            </div>
          ))}
          <Modal
            open={!!pick}
            onClose={() => setPick(null)}
            title="Extras, urgent or design fee"
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setPick(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={!pickItem || !(pickPrice?.unitPrice > 0)}
                  onClick={() => {
                    const ls = quoteLines(pickItem, pickPrice).map((l, k) => ({
                      ...l,
                      qty: String(l.qty),
                      unitPrice: plainMoney(l.unitPrice),
                      ...(k === 0
                        ? { priceItemId: pickItem.id, options: pick.options, urgent: pick.urgent }
                        : { kind: "design" }),
                    }));
                    setLines((p) =>
                      p.length === 1 && (!num(p[0].unitPrice) || p[0].priceItemId === pick.id) ? ls : [...p, ...ls]
                    );
                    setPick(null);
                  }}
                >
                  Use this price
                </Button>
              </div>
            }
          >
            {pick && (
              <div className="space-y-4">
                <Field label="Item">
                  {(a) => (
                    <Select
                      {...a}
                      value={pick.id}
                      onChange={(v) => setPick({ id: v, ...blankCheck(priceList.find((x) => x.id === v)) })}
                      options={priceList.map((x) => ({ value: x.id, label: x.name }))}
                      ariaLabel="Item"
                      searchable
                    />
                  )}
                </Field>
                {pickItem && (
                  <PriceAsk
                    design
                    item={pickItem}
                    rules={pricingRules}
                    v={pick}
                    set={(x) => setPick((p) => ({ ...p, ...x }))}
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
          <Lines
            rows={[
              ["Total", naira(total), true],
              ...(total > 0 && depositDue(total, rules) < total
                ? [[`To start (${rules.depositPct}%)`, naira(depositDue(total, rules))]]
                : []),
            ]}
          />
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-full border border-fg/25 px-5 text-left text-sm font-semibold text-fg transition-colors hover:bg-panel"
          >
            Extras, note or another item
            <Icon name={more ? "minus" : "plus"} size={16} />
          </button>
          {more && (
            <>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="soft" icon="plus" onClick={() => setLines((p) => [...p, { ...emptyLine }])}>
                  Another item
                </Button>
                {priceList.length > 0 && (
                  <Button
                    size="sm"
                    variant="soft"
                    icon="quote"
                    onClick={() => {
                      const l = lines[0],
                        it = priceList.find((x) => x.id === l?.priceItemId);
                      setPick({
                        id: it?.id || "",
                        ...blankCheck(it),
                        ...(it ? { qty: l.qty, size: l.size, options: l.options || [], urgent: !!l.urgent } : {}),
                      });
                    }}
                  >
                    Extras, urgent or design fee
                  </Button>
                )}
              </div>
              <Field label="Note for the customer">
                {(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}
              </Field>
              <Field label="Days the price is valid" className="w-48">
                {(p) => <TextInput {...p} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />}
              </Field>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  if (await run(() => post("/api/admin/quotes", { action: "save", ...body() }), "Draft saved."))
                    reset();
                }}
              >
                Save without sending
              </Button>
            </>
          )}
          <Button
            block
            loading={busy}
            disabled={!total || lines.some((l) => !l.description.trim())}
            onClick={async () => {
              if (await run(() => post("/api/admin/quotes", { action: "send", ...body() }), "Quote sent.")) reset();
            }}
          >
            Send quote
          </Button>
        </div>
      )}
    </div>
  );
}

export function OrderActions({ order }) {
  const { busy, run } = useAct();
  const flow = ORDER_FLOW[order.division] || ORDER_FLOW.core,
    all = [...new Set([...flow, "on_hold", "cancelled"])];
  const [s, setS] = useState(order.status),
    [note, setNote] = useState(""),
    [notify, setNotify] = useState(true);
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
        <Switch checked={notify} onChange={setNotify} label="Tell the customer about this change" />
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
    </div>
  );
}
