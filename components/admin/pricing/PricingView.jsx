"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { itemRow } from "@/lib/core/pricing-form.js";
import { Button, EmptyState, Icon } from "@/components/ui/core";
import { SearchInput } from "@/components/ui/forms";
import { Tabs } from "@/components/ui/nav";
import { Items } from "@/components/ui/rows";
import { useDialogs } from "@/components/ui/feedback";
import { post } from "@/lib/api-client";
import PageHead from "@/components/shell/PageHead";
import { useAct } from "../useAct";
import ItemForm from "./ItemForm";
import PriceCheck from "./PriceCheck";

const NEW = "new";

/** The price list. Phone: the list, then an item on its own page. Computer: the list with the open item beside it.
 *  People who set prices change the item; the others see what a customer would pay. The open item is in the address. */
export default function PricingView({
  items,
  divisions,
  editDivisions,
  groups = {},
  rules,
  canRules,
  canStart,
  start,
}) {
  const dialogs = useDialogs(),
    { busy, run } = useAct();
  const first = items.find((x) => x.id === start.item);
  const [q, setQ] = useState(""),
    [div, setDiv] = useState(
      first?.division || (divisions.some((d) => d.slug === start.division) ? start.division : divisions[0]?.slug) || ""
    ),
    [open, setOpen] = useState(first?.id || (start.item === NEW ? NEW : ""));
  const dirty = useRef(false);
  const canEdit = (d) => editDivisions === null || editDivisions.includes(d);
  const shown = useMemo(
    () => items.filter((i) => i.division === div && (!q || i.name.toLowerCase().includes(q.trim().toLowerCase()))),
    [items, div, q]
  );
  const item = items.find((x) => x.id === open) || null,
    adding = open === NEW && canEdit(div),
    own = canEdit(div);

  /** Show an item (or none) and put it in the address, so Back closes it. */
  const show = (id, d = div) => {
    dirty.current = false;
    setOpen(id);
    setDiv(d);
    const p = new URLSearchParams({
      ...(d !== divisions[0]?.slug ? { division: d } : {}),
      ...(id ? { item: id } : {}),
    });
    const to = `${window.location.pathname}${p.size ? `?${p}` : ""}`;
    window.history[id && !open ? "pushState" : "replaceState"](null, "", to);
    if (id && !open) window.scrollTo({ top: 0 });
  };
  const leave = async (then) => {
    if (dirty.current) {
      const ok = await dialogs.confirm({
        title: "Leave without saving?",
        message: "What you changed here is not saved.",
        confirmLabel: "Leave",
      });
      if (!ok) return;
    }
    then();
  };
  const leaving = useRef(leave);
  leaving.current = leave;
  useEffect(() => {
    let returning = false;
    const read = () => {
      dirty.current = false;
      setOpen(new URLSearchParams(window.location.search).get("item") || "");
    };
    // The phone's Back button with something typed: stay where we are, and ask first.
    const back = () => {
      if (returning) return void (returning = false);
      if (!dirty.current) return read();
      returning = true;
      window.history.forward();
      leaving.current(() => {
        dirty.current = false;
        window.history.back();
      });
    };
    const stay = (e) => dirty.current && e.preventDefault();
    window.addEventListener("popstate", back);
    window.addEventListener("beforeunload", stay);
    return () => {
      window.removeEventListener("popstate", back);
      window.removeEventListener("beforeunload", stay);
    };
  }, []);

  // A phone goes back to the list; a computer keeps the item open beside it.
  const saved = (id) => show(window.matchMedia("(min-width: 1024px)").matches ? id : "");
  const remove = async () => {
    const ok = await dialogs.confirm({
      title: `Remove ${item.name}?`,
      message: "It leaves the price list. Old quotes and jobs keep it.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (ok && (await run(() => post("/api/admin/pricing", { action: "item.delete", id: item.id }), "Removed.")))
      show("");
  };
  const panel = item || adding;
  return (
    <div>
      <div className={panel ? "max-lg:hidden" : ""}>
        <PageHead
          title="Prices"
          action={
            <>
              {canRules && (
                <Button
                  variant="outline"
                  size="sm"
                  icon="cog"
                  className="!border-card !bg-card"
                  href="/admin/pricing/rules"
                >
                  Price rules
                </Button>
              )}
              {own && (
                <Button size="sm" icon="plus" onClick={() => leave(() => show(NEW))}>
                  Add an item
                </Button>
              )}
            </>
          }
        />
      </div>
      {panel && (
        <div className="lg:hidden">
          <PageHead
            title={adding ? "New item" : item.name}
            back={() => leave(() => show(""))}
            action={
              item &&
              own && (
                <Button variant="outline" size="sm" icon="trash" className="!border-card !bg-card" onClick={remove}>
                  Remove
                </Button>
              )
            }
          />
        </div>
      )}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-5">
        <div className={`space-y-3.5 ${panel ? "max-lg:hidden" : ""}`}>
          <SearchInput value={q} onChange={setQ} placeholder="Search items" className="search-pill" />
          {divisions.length > 1 && (
            <Tabs
              tabs={divisions.map((d) => ({ id: d.slug, label: d.name }))}
              value={div}
              onChange={(d) => leave(() => show("", d))}
              className="-mx-4 !max-w-[100vw] px-4 sm:mx-0 sm:!max-w-full sm:px-0"
            />
          )}
          {shown.length ? (
            <Items label="Items">
              {shown.map((it) => {
                const r = itemRow(it, own);
                return (
                  <li key={it.id}>
                    <button
                      type="button"
                      aria-current={it.id === open || undefined}
                      onClick={() => it.id !== open && leave(() => show(it.id))}
                      className={`press flex min-h-[66px] w-full items-center gap-3 rounded-row px-3 py-3 text-left hover:bg-tint/60 active:bg-tint ${it.id === open ? "bg-tint" : ""}`}
                    >
                      {it.images?.[0] && (
                        <img
                          src={it.images[0]}
                          alt=""
                          loading="lazy"
                          className="h-11 w-11 shrink-0 rounded-xl object-cover"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 block text-[15px] font-semibold leading-snug tracking-[-0.01em]">
                          {it.name}
                        </span>
                        <span className="block text-[13px] leading-snug text-muted">{r.sub}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-[15px] font-semibold tabular-nums">{r.value}</span>
                        {r.unit && <span className="block text-[13px] text-muted">{r.unit}</span>}
                      </span>
                      <Icon name="right" size={14} className="shrink-0 text-muted" />
                    </button>
                  </li>
                );
              })}
            </Items>
          ) : (
            <EmptyState icon="quote" title={q ? "Nothing by that name" : "No prices yet"}>
              {q
                ? "Try a shorter word."
                : own
                  ? "Add an item with its name and its price. New jobs, quotes and online requests then use it."
                  : "Items appear here once a director adds them."}
            </EmptyState>
          )}
        </div>
        <div className={panel ? "" : "hidden lg:block"}>
          {adding || (item && canEdit(item.division)) ? (
            <ItemForm
              key={open}
              item={adding ? null : item}
              division={div}
              groups={groups[item?.division || div]}
              rules={rules}
              onSaved={saved}
              onRemove={remove}
              removing={busy}
              onDirty={(x) => (dirty.current = x)}
            />
          ) : item ? (
            <PriceCheck key={open} item={item} rules={rules} canStart={canStart} />
          ) : (
            shown.length > 0 && (
              <p className="rounded-card bg-card p-6 text-muted shadow-sm">
                {own ? "Pick an item to change its price." : "Pick an item to see what a customer pays."}
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
}
