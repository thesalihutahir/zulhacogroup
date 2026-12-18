"use client";
import { useMemo, useState } from "react";
import { post } from "@/lib/api-client";
import { naira, fmtDate } from "@/lib/format";
import { Badge, Button, DataTable, EmptyState, Icon } from "@/components/ui/core";
import { Tabs } from "@/components/ui/nav";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, SearchInput, Switch } from "@/components/ui/forms";
import { useAct } from "../useAct";

const num = (v) => Number(String(v).replace(/,/g, "")) || 0;
const PTONE = {
  pending_approval: "warning",
  approved: "info",
  ordered: "primary",
  received: "success",
  rejected: "danger",
  cancelled: "neutral",
};
const PLABEL = {
  pending_approval: "Awaiting approval",
  approved: "Approved",
  ordered: "Ordered",
  received: "Received",
  rejected: "Rejected",
  cancelled: "Cancelled",
};
const blankItem = (division) => ({
  name: "",
  sku: "",
  division,
  unit: "pcs",
  reorderLevel: "",
  unitCost: "",
  supplierId: "",
  location: "",
  notes: "",
});

export default function InventoryView({ stock, suppliers, purchases, divisions, canEdit, canApprove, me }) {
  const { busy, run } = useAct();
  const [tab, setTab] = useState("stock"),
    [q, setQ] = useState(""),
    [it, setIt] = useState(null),
    [mv, setMv] = useState(null),
    [sp, setSp] = useState(null),
    [po, setPo] = useState(null);
  const supName = Object.fromEntries(suppliers.map((s) => [s.id, s.name]));
  const divName = Object.fromEntries(divisions.map((d) => [d.slug, d.name]));
  const shown = useMemo(
    () => stock.filter((s) => !q || `${s.name} ${s.sku}`.toLowerCase().includes(q.toLowerCase())),
    [stock, q]
  );
  const low = (s) => s.reorderLevel > 0 && s.quantity <= s.reorderLevel;
  const call = (b, m) => run(() => post("/api/admin/inventory", b), m);
  const tabs = [
    { id: "stock", label: "Stock", badge: stock.filter(low).length || null },
    { id: "suppliers", label: "Suppliers" },
    {
      id: "purchases",
      label: "Purchases",
      badge: purchases.filter((p) => p.status === "pending_approval").length || null,
    },
  ];
  const stockCols = [
    {
      key: "name",
      label: "Item",
      render: (s) => (
        <span>
          {s.name}
          <span className="block text-xs text-muted">
            {s.sku || ""}
            {s.location ? ` · ${s.location}` : ""}
          </span>
        </span>
      ),
    },
    { key: "division", label: "Division", render: (s) => divName[s.division] || "Group" },
    {
      key: "quantity",
      label: "On hand",
      render: (s) => (
        <span className="flex items-center gap-2">
          {s.quantity} {s.unit}
          {low(s) && <Badge tone="warning">Low</Badge>}
        </span>
      ),
    },
    { key: "unitCost", label: "Unit cost", render: (s) => (s.unitCost ? naira(s.unitCost) : "–") },
    { key: "supplier", label: "Supplier", render: (s) => supName[s.supplierId] || "–" },
    {
      key: "a",
      label: "",
      render: (s) =>
        canEdit && (
          <span className="flex gap-2">
            <Button size="sm" variant="soft" onClick={() => setMv({ item: s, type: "in", qty: "", reason: "" })}>
              Move
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setIt({
                  ...s,
                  reorderLevel: String(s.reorderLevel || ""),
                  unitCost: String(s.unitCost || ""),
                  supplierId: s.supplierId || "",
                })
              }
            >
              Edit
            </Button>
          </span>
        ),
    },
  ];
  const saveItem = async () => {
    const d = it;
    if (
      await call(
        {
          action: "stock.save",
          id: d.id,
          item: {
            name: d.name,
            sku: d.sku || "",
            division: d.division,
            unit: d.unit || "pcs",
            reorderLevel: num(d.reorderLevel),
            unitCost: num(d.unitCost),
            supplierId: d.supplierId || null,
            location: d.location || "",
            notes: d.notes || "",
          },
        },
        "Item saved."
      )
    )
      setIt(null);
  };
  const saveSupplier = async () => {
    const d = sp;
    if (
      await call(
        {
          action: "supplier.save",
          id: d.id,
          supplier: {
            name: d.name,
            contact: d.contact || "",
            phone: d.phone || "",
            email: d.email || "",
            address: d.address || "",
            notes: d.notes || "",
            active: d.active !== false,
          },
        },
        "Supplier saved."
      )
    )
      setSp(null);
  };
  const poTotal = (po?.items || []).reduce((a, i) => a + num(i.qty) * num(i.unitCost), 0);
  const savePo = async () => {
    if (
      await call(
        {
          action: "purchase.create",
          purchase: {
            supplierId: po.supplierId,
            division: po.division,
            notes: po.notes || "",
            items: po.items
              .filter((i) => i.name)
              .map((i) => ({
                name: i.name,
                qty: num(i.qty),
                unitCost: num(i.unitCost),
                stockItemId: i.stockItemId || null,
              })),
          },
        },
        "Purchase submitted for approval."
      )
    )
      setPo(null);
  };
  const poRow = (p) => (
    <span className="flex flex-wrap gap-2">
      {canApprove && p.status === "pending_approval" && (
        <>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => call({ action: "purchase.approve", id: p.id }, "Purchase approved.")}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => call({ action: "purchase.reject", id: p.id }, "Purchase rejected.")}
          >
            Reject
          </Button>
        </>
      )}
      {canEdit && p.status === "approved" && (
        <Button
          size="sm"
          variant="soft"
          disabled={busy}
          onClick={() => call({ action: "purchase.ordered", id: p.id }, "Marked as ordered.")}
        >
          Mark ordered
        </Button>
      )}
      {canEdit && ["approved", "ordered"].includes(p.status) && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => call({ action: "purchase.receive", id: p.id }, "Received and stock updated.")}
        >
          Receive
        </Button>
      )}
    </span>
  );
  return (
    <div className="space-y-5">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "stock" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={q} onChange={setQ} placeholder="Search stock…" className="flex-1" />
            {canEdit && (
              <Button icon="plus" size="sm" onClick={() => setIt(blankItem(divisions[0]?.slug || "group"))}>
                New item
              </Button>
            )}
          </div>
          <DataTable
            columns={stockCols}
            rows={shown}
            empty={
              <EmptyState icon="box" title="No stock items">
                Add materials and supplies you want to track.
              </EmptyState>
            }
          />
        </div>
      )}
      {tab === "suppliers" && (
        <div className="space-y-4">
          {canEdit && (
            <div className="flex justify-end">
              <Button icon="plus" size="sm" onClick={() => setSp({ name: "", active: true })}>
                New supplier
              </Button>
            </div>
          )}
          {suppliers.length ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {suppliers.map((s) => (
                <li
                  key={s.id}
                  className="flex items-start justify-between gap-3 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line"
                >
                  <div>
                    <p className="text-lg">{s.name}</p>
                    <p className="text-sm text-muted">
                      {[s.contact, s.phone, s.email].filter(Boolean).join(" · ") || "No contact details"}
                    </p>
                    {s.address && <p className="text-sm text-muted">{s.address}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {s.active === false && <Badge>Inactive</Badge>}
                    {canEdit && (
                      <Button size="sm" variant="soft" onClick={() => setSp({ ...s })}>
                        Edit
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="truck" title="No suppliers yet" />
          )}
        </div>
      )}
      {tab === "purchases" && (
        <div className="space-y-4">
          {canEdit && (
            <div className="flex justify-end">
              <Button
                icon="plus"
                size="sm"
                disabled={!suppliers.length}
                onClick={() =>
                  setPo({
                    supplierId: suppliers[0]?.id || "",
                    division: divisions[0]?.slug || "group",
                    notes: "",
                    items: [{ name: "", qty: "1", unitCost: "", stockItemId: "" }],
                  })
                }
              >
                New purchase
              </Button>
            </div>
          )}
          <DataTable
            columns={[
              {
                key: "number",
                label: "Purchase",
                render: (p) => (
                  <span>
                    {p.number}
                    <span className="block text-xs text-muted">{fmtDate(p.createdMs)}</span>
                  </span>
                ),
              },
              { key: "supplierName", label: "Supplier" },
              { key: "division", label: "Division", render: (p) => divName[p.division] || "Group" },
              { key: "total", label: "Total", render: (p) => naira(p.total) },
              {
                key: "status",
                label: "Status",
                render: (p) => (
                  <Badge tone={PTONE[p.status]} dot>
                    {PLABEL[p.status]}
                  </Badge>
                ),
              },
              { key: "a", label: "", render: poRow },
            ]}
            rows={purchases}
            empty={<EmptyState icon="receipt" title="No purchases yet" />}
          />
        </div>
      )}

      <Drawer
        open={!!it}
        onClose={() => setIt(null)}
        title={it?.id ? "Edit stock item" : "New stock item"}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIt(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} disabled={!it?.name} onClick={saveItem}>
              Save
            </Button>
          </>
        }
      >
        {it && (
          <div className="space-y-4">
            <Field label="Name" required>
              {(p) => <TextInput {...p} value={it.name} onChange={(e) => setIt({ ...it, name: e.target.value })} />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Code (SKU)">
                {(p) => (
                  <TextInput {...p} value={it.sku || ""} onChange={(e) => setIt({ ...it, sku: e.target.value })} />
                )}
              </Field>
              <Field label="Unit">
                {(p) => <TextInput {...p} value={it.unit} onChange={(e) => setIt({ ...it, unit: e.target.value })} />}
              </Field>
              <Field label="Division">
                {(p) => (
                  <Select
                    {...p}
                    value={it.division}
                    onChange={(v) => setIt({ ...it, division: v })}
                    ariaLabel="Division"
                    options={divisions.map((d) => ({ value: d.slug, label: d.name }))}
                  />
                )}
              </Field>
              <Field label="Supplier">
                {(p) => (
                  <Select
                    {...p}
                    value={it.supplierId || ""}
                    onChange={(v) => setIt({ ...it, supplierId: v })}
                    ariaLabel="Supplier"
                    placeholder="None"
                    options={[{ value: "", label: "None" }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))]}
                  />
                )}
              </Field>
              <Field label="Reorder level" hint="Warn when stock falls to this.">
                {(p) => (
                  <TextInput
                    {...p}
                    inputMode="decimal"
                    value={it.reorderLevel}
                    onChange={(e) => setIt({ ...it, reorderLevel: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Unit cost (₦)">
                {(p) => (
                  <TextInput
                    {...p}
                    inputMode="decimal"
                    value={it.unitCost}
                    onChange={(e) => setIt({ ...it, unitCost: e.target.value })}
                  />
                )}
              </Field>
            </div>
            <Field label="Location">
              {(p) => (
                <TextInput
                  {...p}
                  value={it.location || ""}
                  onChange={(e) => setIt({ ...it, location: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Drawer>
      <Modal
        open={!!mv}
        onClose={() => setMv(null)}
        title={mv ? `Move stock: ${mv.item.name}` : ""}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setMv(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (
                  await call(
                    { action: "stock.move", id: mv.item.id, type: mv.type, qty: num(mv.qty), reason: mv.reason },
                    "Stock updated."
                  )
                )
                  setMv(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {mv && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              On hand: {mv.item.quantity} {mv.item.unit}
            </p>
            <Field label="What happened?">
              {(p) => (
                <Select
                  {...p}
                  value={mv.type}
                  onChange={(v) => setMv({ ...mv, type: v })}
                  ariaLabel="Type"
                  options={[
                    { value: "in", label: "Stock received (add)" },
                    { value: "out", label: "Stock used (remove)" },
                    { value: "adjust", label: "Stock count (set total)" },
                  ]}
                />
              )}
            </Field>
            <Field label={mv.type === "adjust" ? "Counted total" : "Quantity"}>
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="decimal"
                  value={mv.qty}
                  onChange={(e) => setMv({ ...mv, qty: e.target.value })}
                />
              )}
            </Field>
            <Field label="Reason or order reference">
              {(p) => <TextInput {...p} value={mv.reason} onChange={(e) => setMv({ ...mv, reason: e.target.value })} />}
            </Field>
          </div>
        )}
      </Modal>
      <Drawer
        open={!!sp}
        onClose={() => setSp(null)}
        title={sp?.id ? "Edit supplier" : "New supplier"}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setSp(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} disabled={!sp?.name} onClick={saveSupplier}>
              Save
            </Button>
          </>
        }
      >
        {sp && (
          <div className="space-y-4">
            <Field label="Name" required>
              {(p) => <TextInput {...p} value={sp.name} onChange={(e) => setSp({ ...sp, name: e.target.value })} />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contact person">
                {(p) => (
                  <TextInput
                    {...p}
                    value={sp.contact || ""}
                    onChange={(e) => setSp({ ...sp, contact: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Phone">
                {(p) => (
                  <TextInput {...p} value={sp.phone || ""} onChange={(e) => setSp({ ...sp, phone: e.target.value })} />
                )}
              </Field>
            </div>
            <Field label="Email">
              {(p) => (
                <TextInput
                  {...p}
                  type="email"
                  value={sp.email || ""}
                  onChange={(e) => setSp({ ...sp, email: e.target.value })}
                />
              )}
            </Field>
            <Field label="Address">
              {(p) => (
                <TextInput
                  {...p}
                  value={sp.address || ""}
                  onChange={(e) => setSp({ ...sp, address: e.target.value })}
                />
              )}
            </Field>
            <Field label="Notes">
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  value={sp.notes || ""}
                  onChange={(e) => setSp({ ...sp, notes: e.target.value })}
                />
              )}
            </Field>
            <Switch
              checked={sp.active !== false}
              onChange={(v) => setSp({ ...sp, active: v })}
              label="Active supplier"
            />
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!po}
        onClose={() => setPo(null)}
        title="New purchase"
        width="sm:max-w-xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPo(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} disabled={!po?.items.some((i) => i.name)} onClick={savePo}>
              Submit for approval
            </Button>
          </>
        }
      >
        {po && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Supplier">
                {(p) => (
                  <Select
                    {...p}
                    value={po.supplierId}
                    onChange={(v) => setPo({ ...po, supplierId: v })}
                    ariaLabel="Supplier"
                    options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
                  />
                )}
              </Field>
              <Field label="Division">
                {(p) => (
                  <Select
                    {...p}
                    value={po.division}
                    onChange={(v) => setPo({ ...po, division: v })}
                    ariaLabel="Division"
                    options={divisions.map((d) => ({ value: d.slug, label: d.name }))}
                  />
                )}
              </Field>
            </div>
            <div className="space-y-3">
              {po.items.map((i, n) => (
                <div key={n} className="grid gap-2 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[1fr_80px_120px_auto]">
                  <div className="space-y-2">
                    <TextInput
                      aria-label="Item"
                      placeholder="Item"
                      value={i.name}
                      onChange={(e) =>
                        setPo({ ...po, items: po.items.map((x, m) => (m === n ? { ...x, name: e.target.value } : x)) })
                      }
                    />
                    <Select
                      value={i.stockItemId || ""}
                      ariaLabel="Link to stock item"
                      placeholder="Not tracked in stock"
                      onChange={(v) =>
                        setPo({
                          ...po,
                          items: po.items.map((x, m) =>
                            m === n
                              ? { ...x, stockItemId: v, name: x.name || stock.find((s) => s.id === v)?.name || "" }
                              : x
                          ),
                        })
                      }
                      options={[
                        { value: "", label: "Not tracked in stock" },
                        ...stock
                          .filter((s) => s.division === po.division || s.division === "group")
                          .map((s) => ({ value: s.id, label: s.name })),
                      ]}
                    />
                  </div>
                  <TextInput
                    aria-label="Quantity"
                    inputMode="decimal"
                    placeholder="Qty"
                    value={i.qty}
                    onChange={(e) =>
                      setPo({ ...po, items: po.items.map((x, m) => (m === n ? { ...x, qty: e.target.value } : x)) })
                    }
                  />
                  <TextInput
                    aria-label="Unit cost"
                    inputMode="decimal"
                    placeholder="Unit ₦"
                    value={i.unitCost}
                    onChange={(e) =>
                      setPo({
                        ...po,
                        items: po.items.map((x, m) => (m === n ? { ...x, unitCost: e.target.value } : x)),
                      })
                    }
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Remove"
                    disabled={po.items.length === 1}
                    onClick={() => setPo({ ...po, items: po.items.filter((_, m) => m !== n) })}
                  >
                    <Icon name="trash" size={16} />
                  </Button>
                </div>
              ))}
              <Button
                variant="soft"
                size="sm"
                icon="plus"
                onClick={() =>
                  setPo({ ...po, items: [...po.items, { name: "", qty: "1", unitCost: "", stockItemId: "" }] })
                }
              >
                Add a line
              </Button>
            </div>
            <Field label="Notes">
              {(p) => (
                <Textarea {...p} rows={2} value={po.notes} onChange={(e) => setPo({ ...po, notes: e.target.value })} />
              )}
            </Field>
            <p className="text-xl">Total {naira(poTotal)}</p>
          </div>
        )}
      </Drawer>
    </div>
  );
}
