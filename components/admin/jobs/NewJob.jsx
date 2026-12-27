"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import { price, quoteLines, depositDue, pricingRules } from "@/lib/core/pricing.js";
import { NEW_REQUEST_SOURCES } from "@/lib/core/requests-list.js";
import { today } from "@/lib/core/jobs-list.js";
import { Button, Icon } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { useToast } from "@/components/ui/feedback";
import { Field, TextInput, Textarea, Select, DatePicker, Checkbox, Switch } from "@/components/ui/forms";
import { Lines } from "./parts";

const OTHER = "other";
const num = (v) => Number(String(v).replace(/[^\d.]/g, "")) || 0;
const card = "soft-fields space-y-4 rounded-card bg-card p-5 shadow-sm";
const blank = () => ({
  key: Math.random().toString(36).slice(2),
  id: "",
  text: "",
  qty: "",
  each: "",
  opts: [],
  urgent: false,
});

/** The lines one item adds to the sale: from the price list, or typed by hand. */
function linesOf(it, list, rules) {
  const qty = num(it.qty) || 0,
    item = list.find((x) => x.id === it.id);
  if (item) {
    if (!qty) return [];
    const p = price(item, qty, { options: it.opts, urgent: it.urgent, rules });
    return quoteLines(item, p).map(({ description, unitPrice }) => ({
      description,
      qty,
      unitPrice,
      priceItemId: item.id,
      options: it.opts,
      urgent: it.urgent,
    }));
  }
  return it.text.trim() ? [{ description: it.text.trim(), qty: qty || 1, unitPrice: num(it.each) }] : [];
}

/** A walk-in job on one screen: who, what, how many, when. Then send the price or take the payment. */
export default function NewJob({ divisions, priceList, rules, lead = null, canPrice, canPay }) {
  const router = useRouter(),
    toast = useToast();
  const [c, setC] = useState({ name: lead?.name || "", phone: lead?.phone || "", email: "", organisation: "" }),
    [known, setKnown] = useState(false),
    [division, setDivision] = useState(
      (lead && divisions.some((d) => d.slug === lead.division) ? lead.division : divisions[0]?.slug) || ""
    ),
    [items, setItems] = useState([blank()]),
    [due, setDue] = useState(""),
    [notes, setNotes] = useState(lead?.need || ""),
    [source, setSource] = useState(lead ? "website" : "walk-in"),
    [design, setDesign] = useState(""),
    [files, setFiles] = useState([]),
    [more, setMore] = useState(!!lead),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const fileInput = useRef(null);
  const list = useMemo(() => priceList.filter((x) => x.division === division), [priceList, division]);
  const R = useMemo(() => pricingRules(rules), [rules]);
  const lines = useMemo(() => {
    const l = items.flatMap((it) => linesOf(it, list, rules));
    const fee = num(design);
    return fee ? [...l, { description: "Design", qty: 1, unitPrice: Math.max(fee, R.designMin), kind: "design" }] : l;
  }, [items, list, rules, design, R]);
  const total = Math.round(lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) * 100) / 100;
  const priced = lines.length > 0 && lines.every((l) => l.unitPrice > 0);
  const who = c.name.trim().length > 1 && c.phone.replace(/\D/g, "").length > 6;
  const setItem = (key, patch) => setItems((p) => p.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const small = items
    .map((it) => [it, list.find((x) => x.id === it.id)])
    .find(([it, x]) => x?.minQty && num(it.qty) && num(it.qty) < x.minQty);

  async function go(next) {
    setBusy(next);
    setError("");
    try {
      const r = await post("/api/admin/jobs", {
        next,
        division,
        source,
        contact: { ...c, organisation: c.organisation || null },
        items: next === "request" ? [] : lines,
        summary:
          next === "request"
            ? lines
                .map((l) => l.description)
                .join(", ")
                .slice(0, 140)
            : undefined,
        deadline: due || null,
        notes,
        leadId: lead?.id || null,
      });
      // The job is saved. A file that fails to upload is reported, and can be added again on the job.
      let failed = 0;
      for (const f of files)
        try {
          const u = await uploadTo("staff/{uid}", f, () => {});
          await post("/api/admin/files", {
            requestId: r.id,
            path: u.path,
            name: f.name,
            visibility: "customer",
            kind: "file",
          });
        } catch {
          failed++;
        }
      if (failed)
        toast.error(
          `${failed} file${failed > 1 ? "s" : ""} did not upload. Add ${failed > 1 ? "them" : "it"} again on the job.`
        );
      if (next !== "pay") play("success", { voice: "admin" });
      if (next === "quote") toast.success("Quote ready. Send it on WhatsApp from the job.");
      if (next === "request") toast.success("Job saved.");
      router.push(`/admin/jobs/${r.id}${next === "pay" ? "?pay=1" : ""}`);
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
      setBusy("");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-4">
        <section className={card}>
          <Customer c={c} setC={setC} known={known} setKnown={setKnown} />
          {divisions.length > 1 && (
            <Field label="Division">
              {(p) => (
                <Select
                  {...p}
                  value={division}
                  onChange={(v) => {
                    setDivision(v);
                    setItems([blank()]);
                  }}
                  ariaLabel="Division"
                  options={divisions.map((d) => ({ value: d.slug, label: d.name }))}
                />
              )}
            </Field>
          )}
        </section>

        <section className={card}>
          {items.map((it, i) => {
            const item = list.find((x) => x.id === it.id),
              typed = !list.length || it.id === OTHER;
            return (
              <div key={it.key} className={i ? "space-y-4 border-t border-line pt-4" : "space-y-4"}>
                {list.length > 0 && (
                  <Field label={i ? "Next item" : "What do they need?"}>
                    {(p) => (
                      <Select
                        {...p}
                        value={it.id}
                        onChange={(v) => {
                          const x = list.find((y) => y.id === v);
                          setItem(it.key, {
                            id: v,
                            opts: [],
                            urgent: false,
                            qty: it.qty || (x?.minQty ? String(x.minQty) : ""),
                          });
                        }}
                        ariaLabel="What do they need?"
                        placeholder="Choose from the price list"
                        searchable={list.length > 6}
                        options={[
                          ...list.map((x) => ({ value: x.id, label: x.name })),
                          { value: OTHER, label: "Something else", hint: "Type it and give the price" },
                        ]}
                      />
                    )}
                  </Field>
                )}
                {typed && (
                  <Field label={list.length ? "Describe it" : i ? "Next item" : "What do they need?"}>
                    {(p) => (
                      <TextInput
                        {...p}
                        value={it.text}
                        placeholder="A5 flyers, both sides"
                        onChange={(e) => setItem(it.key, { text: e.target.value })}
                      />
                    )}
                  </Field>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="How many?">
                    {(p) => (
                      <TextInput
                        {...p}
                        inputMode="numeric"
                        value={it.qty}
                        placeholder="1"
                        onChange={(e) => setItem(it.key, { qty: e.target.value.replace(/\D/g, "") })}
                      />
                    )}
                  </Field>
                  {typed ? (
                    <Field label="Price each (₦)">
                      {(p) => (
                        <TextInput
                          {...p}
                          inputMode="decimal"
                          value={it.each}
                          placeholder={canPrice ? "Leave empty to price later" : "Priced later"}
                          disabled={!canPrice}
                          onChange={(e) => setItem(it.key, { each: e.target.value.replace(/[^\d.]/g, "") })}
                        />
                      )}
                    </Field>
                  ) : (
                    i === 0 && <DueField due={due} setDue={setDue} />
                  )}
                </div>
                {typed && i === 0 && <DueField due={due} setDue={setDue} />}
                {item?.options?.length > 0 && (
                  <div className="space-y-2">
                    <p className="field-label">Extras</p>
                    {item.options.map((o, n) => (
                      <Checkbox
                        key={n}
                        className="flex"
                        checked={it.opts.includes(n)}
                        onChange={(v) =>
                          setItem(it.key, { opts: v ? [...it.opts, n] : it.opts.filter((x) => x !== n) })
                        }
                        label={o.label}
                      />
                    ))}
                  </div>
                )}
                {item && (
                  <Switch
                    checked={it.urgent}
                    onChange={(v) => setItem(it.key, { urgent: v })}
                    label={`Urgent, under 48 hours (+${R.urgentPct}%)`}
                  />
                )}
                {items.length > 1 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="trash"
                    className="!px-0"
                    onClick={() => setItems((p) => p.filter((x) => x.key !== it.key))}
                  >
                    Remove this item
                  </Button>
                )}
              </div>
            );
          })}
          <Button size="sm" variant="soft" icon="plus" onClick={() => setItems((p) => [...p, blank()])}>
            Add another item
          </Button>
        </section>

        <section className={card}>
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left font-medium"
          >
            Note, file, design or email
            <Icon name="down" size={18} className={`text-muted transition-transform ${more ? "rotate-180" : ""}`} />
          </button>
          {more && (
            <>
              <Field label="Note for the job">
                {(p) => (
                  <Textarea
                    {...p}
                    rows={3}
                    value={notes}
                    placeholder="Size, paper, colours, anything agreed"
                    onChange={(e) => setNotes(e.target.value)}
                  />
                )}
              </Field>
              <div>
                <Button size="sm" variant="soft" icon="upload" onClick={() => fileInput.current.click()}>
                  Add a file
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  className="sr-only"
                  tabIndex={-1}
                  aria-label="Files for this job"
                  onChange={(e) => {
                    const f = [...e.target.files];
                    setFiles((p) => [...p, ...f].slice(0, 5));
                    e.target.value = "";
                  }}
                />
                {files.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm">
                    {files.map((f, i) => (
                      <li key={`${f.name}${i}`} className="flex items-center justify-between gap-3">
                        <span className="truncate">{f.name}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${f.name}`}
                          className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-panel"
                          onClick={() => setFiles((p) => p.filter((_, n) => n !== i))}
                        >
                          <Icon name="close" size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {canPrice && (
                <Field label="Design fee (₦)" hint={`Only when we design it. At least ${naira(R.designMin)}.`}>
                  {(p) => (
                    <TextInput
                      {...p}
                      inputMode="numeric"
                      value={design}
                      onChange={(e) => setDesign(e.target.value.replace(/\D/g, ""))}
                    />
                  )}
                </Field>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email" hint="So they can follow the job in their account.">
                  {(p) => (
                    <TextInput
                      {...p}
                      type="email"
                      value={c.email}
                      onChange={(e) => setC({ ...c, email: e.target.value })}
                    />
                  )}
                </Field>
                <Field label="Company or school">
                  {(p) => (
                    <TextInput
                      {...p}
                      value={c.organisation}
                      onChange={(e) => setC({ ...c, organisation: e.target.value })}
                    />
                  )}
                </Field>
              </div>
              <Field label="How did they reach us?">
                {(p) => (
                  <Select
                    {...p}
                    value={source}
                    onChange={setSource}
                    options={NEW_REQUEST_SOURCES}
                    ariaLabel="How did they reach us?"
                  />
                )}
              </Field>
            </>
          )}
        </section>
      </div>

      <div className="space-y-4 pb-20 sm:pb-0 lg:sticky lg:top-6">
        <section className="rounded-card bg-card p-5 shadow-sm" aria-live="polite">
          {priced ? (
            <>
              <Lines
                rows={[
                  ...lines.map((l) => [
                    `${l.description}, ${l.qty.toLocaleString("en-NG")} at ${naira(l.unitPrice)}`,
                    naira(l.qty * l.unitPrice),
                  ]),
                  ["Total", naira(total), true],
                ]}
              />
              {depositDue(total, R) < total && (
                <p className="mt-3 text-sm text-muted">
                  {naira(depositDue(total, R))} ({R.depositPct}%) is the usual payment to start.
                </p>
              )}
              {small && (
                <p className="mt-3 text-sm text-warning-fg">
                  The smallest order for {small[1].name} is {Number(small[1].minQty).toLocaleString("en-NG")}.
                </p>
              )}
            </>
          ) : (
            <p className="text-muted">
              {lines.length
                ? "No price yet. Save the job now and price it later."
                : "The price shows here once you choose an item."}
            </p>
          )}
        </section>
        {error && (
          <p role="alert" className="rounded-card bg-danger-bg p-4 text-danger-fg">
            {error}
          </p>
        )}
        <StickyBar className="sm:!mt-4">
          {priced && canPrice ? (
            <>
              <Button
                variant="outline"
                className="flex-1 !bg-card !px-3"
                loading={busy === "quote"}
                disabled={!who || !!busy}
                onClick={() => go("quote")}
              >
                Send quote
              </Button>
              {canPay && (
                <Button
                  className="flex-1 !px-3"
                  loading={busy === "pay"}
                  disabled={!who || !!busy}
                  onClick={() => go("pay")}
                >
                  Take payment
                </Button>
              )}
            </>
          ) : (
            <Button
              block
              loading={busy === "request"}
              disabled={!who || !!busy || (!lines.length && notes.trim().length < 2)}
              onClick={() => go("request")}
            >
              Save job
            </Button>
          )}
        </StickyBar>
      </div>
    </div>
  );
}

const DueField = ({ due, setDue }) => (
  <Field label="Due">
    {(p) => <DatePicker {...p} value={due} onChange={setDue} min={today()} placeholder="Any day" ariaLabel="Due" />}
  </Field>
);

/** Name and phone, with customers we already know offered while typing either one. */
function Customer({ c, setC, known, setKnown }) {
  const [found, setFound] = useState([]),
    [q, setQ] = useState("");
  useEffect(() => {
    if (q.trim().length < 3) return setFound([]);
    let live = true;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/admin/customers/find?q=${encodeURIComponent(q.trim())}`).catch(() => null);
      const j = r?.ok ? await r.json() : { results: [] };
      if (live) setFound(j.results);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  const type = (k, v) => {
    setC({ ...c, [k]: v });
    setKnown(false);
    setQ(v);
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer’s name">
          {(p) => <TextInput {...p} autoComplete="off" value={c.name} onChange={(e) => type("name", e.target.value)} />}
        </Field>
        <Field label="Phone or WhatsApp">
          {(p) => (
            <TextInput
              {...p}
              type="tel"
              autoComplete="off"
              value={c.phone}
              onChange={(e) => type("phone", e.target.value)}
            />
          )}
        </Field>
      </div>
      {known && <p className="!mt-2 text-sm font-medium text-success-fg">Already a customer. Details filled in.</p>}
      {!known && found.length > 0 && (
        <ul className="!mt-2 rounded-row bg-tint p-1.5" aria-label="Customers we know">
          {found.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => {
                  setC({ name: x.name, phone: x.phone, email: x.email, organisation: x.organisation });
                  setKnown(true);
                  setFound([]);
                  setQ("");
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-[14px] px-3 text-left hover:bg-card"
              >
                <Icon name="user" size={18} className="text-primary" />
                <span className="min-w-0 flex-1 truncate">
                  {x.name}
                  {x.organisation ? `, ${x.organisation}` : ""}
                </span>
                <span className="text-sm tabular-nums text-muted">{x.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
