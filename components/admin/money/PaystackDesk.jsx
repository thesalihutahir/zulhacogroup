"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { play } from "@/lib/sound";
import { Badge, Button, EmptyState } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Head, Item, Items } from "@/components/ui/rows";
import { useDialogs } from "@/components/ui/feedback";
import { Choice, Hint, Lines } from "@/components/admin/jobs/parts";
import { useAct } from "@/components/admin/useAct";
import ProveBox from "./ProveBox";

const EMPTY = {
  in: ["No online payments yet", "What customers pay on the website shows here."],
  out: ["Nothing sent out yet", "Money sent from Paystack shows here, with what became of it."],
  bank: ["Nothing paid to the bank yet", "Paystack pays our balance into the bank. Each payout shows here."],
};

/** Everything under the balance: what needs a person, then the three lists. A row opens its details and its buttons. */
export default function PaystackDesk({ needs, tabs, silent, email }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const [tab, setTab] = useState(tabs[0].id),
    [open, setOpen] = useState(null),
    [proving, setProving] = useState(null); // an action of the CEO's or CFO's own that needs their password
  const now = tabs.find((t) => t.id === tab) || tabs[0];

  const act = async (a) => {
    if (a.prove) {
      setOpen(null);
      return setProving(a);
    }
    let body = a.body;
    if (a.confirm) {
      const { label, ...c } = a.confirm;
      if (!(await dialogs.confirm({ ...c, confirmLabel: label }))) return;
    }
    if (a.ask) {
      const said = await dialogs.prompt({ title: a.ask.title, label: a.ask.label, confirmLabel: "Save" });
      if (!said) return;
      body = { ...body, [a.ask.key]: said };
    }
    const r = await run(() => post("/api/admin/payments", body));
    play(r ? "success" : "error", { voice: "admin" });
    if (r) setOpen(null);
  };
  const row = (r) => (
    <Item
      key={r.id}
      icon={r.icon}
      tone={r.tone}
      title={r.title}
      sub={r.sub}
      value={r.value}
      status={r.status}
      statusTone={r.statusTone}
      {...(r.href ? { href: r.href } : { onClick: () => setOpen(r) })}
    />
  );
  return (
    <>
      {needs.length > 0 && (
        <>
          <Head title="Needs you" />
          <Items label="Needs you" className="mb-3">
            {needs.map(row)}
          </Items>
        </>
      )}
      {tabs.length > 1 && (
        <Choice
          card
          label="What to show"
          value={now.id}
          onChange={setTab}
          options={tabs.map((t) => ({ value: t.id, label: t.label }))}
        />
      )}
      {(now.failed || (silent && now.id === "in")) && (
        <Hint icon="alert" className="mt-3 px-1">
          Paystack did not answer just now.{" "}
          {now.id === "in" ? "This is what we last knew." : "Refresh in a minute to see this list."}
        </Hint>
      )}
      <div className="mt-3">
        {now.rows.length ? (
          <Items label={now.label}>{now.rows.map(row)}</Items>
        ) : (
          !now.failed && (
            <EmptyState icon="card" title={EMPTY[now.id][0]}>
              {EMPTY[now.id][1]}
            </EmptyState>
          )
        )}
      </div>
      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.title}
        footer={
          open?.actions.length ? (
            <>
              {[...open.actions]
                .sort((a, b) => !!a.main - !!b.main)
                .map((a) => (
                  <Button
                    key={a.label}
                    className="flex-1"
                    variant={a.main ? "primary" : "outline"}
                    {...(a.href ? { href: a.href } : { disabled: busy, onClick: () => act(a) })}
                  >
                    {a.label}
                  </Button>
                ))}
            </>
          ) : null
        }
      >
        {open && (
          <>
            {open.value && (
              <p className="mb-5 text-[1.75rem] font-bold tabular-nums tracking-[-0.03em]">{open.value}</p>
            )}
            <Lines
              rows={open.lines
                .filter(([, v]) => v)
                .map(([k, v]) => [
                  k,
                  k === "Status" ? (
                    <Badge tone={open.statusTone} dot>
                      {v}
                    </Badge>
                  ) : (
                    <span className="break-words">{v}</span>
                  ),
                ])}
            />
            {open.note && <Hint className="mt-5">{open.note}</Hint>}
          </>
        )}
      </Drawer>
      <ProveBox
        open={!!proving}
        title={proving?.prove.title}
        text={proving?.prove.text}
        email={email}
        action={proving?.label}
        onClose={() => setProving(null)}
        onDone={async (proof) => {
          try {
            const r = await post("/api/admin/payments", { ...proving.body, ...proof });
            play("success", { voice: "admin" });
            setProving(null);
            await run(async () => r);
          } catch (e) {
            play("error", { voice: "admin" });
            throw e;
          }
        }}
      />
    </>
  );
}
