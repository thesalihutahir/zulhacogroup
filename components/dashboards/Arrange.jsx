"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon, Button } from "@/components/ui/core";
import { post } from "@/lib/api-client";
import { useToast } from "@/components/ui/feedback";

function sortBy(items, order = []) {
  const at = new Map(order.map((k, i) => [k, i]));
  return [...items].sort(
    (a, b) => (at.get(a.key) ?? 1e3 + items.indexOf(a)) - (at.get(b.key) ?? 1e3 + items.indexOf(b))
  );
}

/** List editor shared by both Home sections: move items up or down, then save for this person. */
function Arranger({ items, onSave, onCancel, busy }) {
  const [list, setList] = useState(items);
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    setList(n);
  };
  return (
    <div className="rounded-card bg-card p-3 shadow-sm">
      <p className="px-1 pb-2 text-sm text-muted">The first ones show on Home. Move what you use most to the top.</p>
      <ol className="divide-y divide-line">
        {list.map((it, i) => (
          <li key={it.key} className="flex items-center gap-2 py-1.5 pl-1">
            <span className="w-6 text-right text-sm tabular-nums text-muted">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-[15px]">{it.label}</span>
            <button
              type="button"
              onClick={() => move(i, -1)}
              disabled={i === 0}
              aria-label={`Move ${it.label} up`}
              className="grid h-10 w-10 place-items-center rounded-full hover:bg-tint disabled:opacity-30"
            >
              <Icon name="up" size={18} />
            </button>
            <button
              type="button"
              onClick={() => move(i, 1)}
              disabled={i === list.length - 1}
              aria-label={`Move ${it.label} down`}
              className="grid h-10 w-10 place-items-center rounded-full hover:bg-tint disabled:opacity-30"
            >
              <Icon name="down" size={18} />
            </button>
          </li>
        ))}
      </ol>
      <div className="flex gap-2 pt-3">
        <Button size="sm" loading={busy} onClick={() => onSave(list.map((x) => x.key))}>
          Save order
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function useArrange(id, items, order) {
  const toast = useToast();
  const [saved, setSaved] = useState(order || []);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const sorted = sortBy(items, saved);
  const save = async (keys) => {
    setBusy(true);
    try {
      await post("/api/me/prefs", { key: id, order: keys });
      setSaved(keys);
      setEditing(false);
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  };
  return { sorted, editing, setEditing, busy, save, all, setAll };
}

function Heading({ title, onArrange, editing }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 className="!text-[1.0625rem] !font-semibold !tracking-[-0.01em]">{title}</h2>
      {!editing && (
        <button
          type="button"
          onClick={onArrange}
          className="min-h-[36px] rounded-full px-3 text-sm font-medium text-link hover:bg-tint"
        >
          Arrange
        </button>
      )}
    </div>
  );
}

/** Figures on Home: phones show the first `rows` and a More row; tablets and desktop show all as tiles. */
export function ArrangeFigures({ id, title, items, order, rows = 2, cols = "grid-cols-2 lg:grid-cols-4" }) {
  const a = useArrange(id, items, order);
  const extra = a.sorted.length - rows;
  return (
    <section aria-label={title}>
      <Heading title={title} editing={a.editing} onArrange={() => a.setEditing(true)} />
      {a.editing ? (
        <Arranger items={a.sorted} busy={a.busy} onSave={a.save} onCancel={() => a.setEditing(false)} />
      ) : (
        <div
          className={`flex flex-col divide-y divide-line overflow-hidden rounded-card bg-card shadow-sm sm:grid sm:gap-4 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:bg-transparent sm:shadow-none ${cols}`}
        >
          {a.sorted.map((it, i) => (
            <div key={it.key} className={!a.all && i >= rows ? "max-sm:hidden" : ""}>
              {it.node}
            </div>
          ))}
          {extra > 0 && (
            <button
              type="button"
              onClick={() => a.setAll(!a.all)}
              aria-expanded={a.all}
              className="flex min-h-[48px] items-center justify-center gap-1.5 text-sm font-medium text-link sm:hidden"
            >
              {a.all ? "Show less" : `${extra} more`}
              <Icon name={a.all ? "up" : "down"} size={16} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Home menu (phones): one row of four tiles; the last is More, which opens the rest right here. */
export function ArrangeMenu({ id = "menu", title = "Menu", items, order }) {
  const a = useArrange(
    id,
    items.map((i) => ({ ...i, key: i.href })),
    order
  );
  const fits = a.sorted.length <= 4;
  const shown = fits || a.all ? a.sorted : a.sorted.slice(0, 3);
  const tile =
    "flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-row bg-card px-1 py-3 text-center text-[13px] font-medium leading-tight text-fg no-underline shadow-sm active:scale-[0.98]";
  return (
    <section aria-label={title} className="sm:hidden">
      <Heading title={title} editing={a.editing} onArrange={() => a.setEditing(true)} />
      {a.editing ? (
        <Arranger items={a.sorted} busy={a.busy} onSave={a.save} onCancel={() => a.setEditing(false)} />
      ) : (
        <ul className="grid grid-cols-4 gap-2.5">
          {shown.map((i) => (
            <li key={i.key}>
              <Link href={i.href} className={tile}>
                <Icon name={i.icon} size={24} className="text-link" />
                <span className="line-clamp-2">{i.label}</span>
              </Link>
            </li>
          ))}
          {!fits && (
            <li>
              <button type="button" onClick={() => a.setAll(!a.all)} aria-expanded={a.all} className={`${tile} w-full`}>
                <Icon name={a.all ? "up" : "more"} size={24} className="text-link" />
                <span>{a.all ? "Less" : "More"}</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
