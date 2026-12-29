"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { play } from "@/lib/sound";
import { naira } from "@/lib/format";
import { Button } from "@/components/ui/core";
import { Facts } from "@/components/Facts";
import { Field, TextInput, Switch } from "@/components/ui/forms";
import { Head, Item, Items } from "@/components/ui/rows";
import { useToast } from "@/components/ui/feedback";
import MoneyInput from "@/components/ui/MoneyInput";
import { useAct } from "../useAct";

export const CARD = "rounded-card bg-card p-[18px] shadow-sm sm:p-6";
export const BIZ = "Only the CEO or CFO can change this.";
/** Text from a box to a number: "250,000" to 250000, empty to 0. */
export const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
export const upTo = (v) => (num(v) ? `Up to ${naira(num(v))}` : "Nothing without asking");
export const Note = ({ children }) => <p className="mt-3 px-1 text-sm text-muted">{children}</p>;

/**
 * One part of the settings: a heading, what is saved, and an Edit button that turns it into a form.
 * `start()` gives the form's values, `children(f, set)` draws the boxes, `body(f)` is what is sent. `locked`: the reason
 * this person cannot change it.
 */
export function Part({ title, first, rows, view, locked, start, children, body }) {
  const { busy, run } = useAct();
  const [f, setF] = useState(null); // the form while editing, otherwise null
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    if (await run(() => post("/api/admin/settings", body(f)))) setF(null);
  };
  return (
    <section>
      <Head title={title} className={first ? "!mt-0" : ""} />
      {f ? (
        <form onSubmit={save} className={`soft-fields space-y-4 ${CARD}`}>
          {children(f, set)}
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" loading={busy}>
              Save
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setF(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className={CARD}>
          {view || <Facts rows={rows} />}
          {locked ? (
            <p className="mt-4 text-sm text-muted">{locked}</p>
          ) : (
            <Button
              size="sm"
              variant="soft"
              icon="edit"
              className="mt-4"
              aria-label={`Edit ${title}`}
              onClick={() => setF(start())}
            >
              Edit
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/** A text box for one value of the form. */
export const Text = ({ f, set, k, label, hint, ...props }) => (
  <Field label={label} hint={hint}>
    {(p) => <TextInput {...p} {...props} value={f[k] ?? ""} onChange={(e) => set(k, e.target.value)} />}
  </Field>
);

/** A money box for one value of the form. */
export const Naira = ({ f, set, k, label, hint, ...props }) => (
  <Field label={label} hint={hint}>
    {(p) => <MoneyInput {...p} {...props} value={f[k]} onChange={(v) => set(k, v)} />}
  </Field>
);

/** Switches that save at once. rows: { k, title, sub, on, off (cannot be changed now), body(on) }. */
export function Switches({ label, rows, locked }) {
  const toast = useToast();
  const { router } = useAct();
  const [mine, setMine] = useState({}), // what was just flipped, until the page has the saved answer
    [busy, setBusy] = useState("");
  const flip = async (r, on) => {
    setBusy(r.k);
    setMine((p) => ({ ...p, [r.k]: on }));
    try {
      await post("/api/admin/settings", r.body(on));
      play("tap", { voice: "admin" });
      router.refresh();
    } catch (e) {
      setMine((p) => ({ ...p, [r.k]: !on }));
      play("error", { voice: "admin" });
      toast.error(e.message);
    }
    setBusy("");
  };
  return (
    <>
      <Items label={label}>
        {rows.map((r) => (
          <Item key={r.k} title={r.title} sub={r.sub}>
            <Switch
              ariaLabel={r.title}
              checked={r.off ? false : (mine[r.k] ?? r.on)}
              disabled={!!locked || !!busy || !!r.off}
              onChange={(on) => flip(r, on)}
            />
          </Item>
        ))}
      </Items>
      {locked && <Note>{locked}</Note>}
    </>
  );
}
