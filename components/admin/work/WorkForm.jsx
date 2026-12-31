"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { MAX_WORK_PICTURES, workMonth, workProblem } from "@/lib/core/work.js";
import { Button } from "@/components/ui/core";
import { DatePicker, Field, Select, Switch, Textarea, TextInput } from "@/components/ui/forms";
import { useDialogs, useToast } from "@/components/ui/feedback";
import { WorkCard } from "@/components/site/Work";
import PicturePicker from "../PicturePicker";
import { useAct } from "../useAct";

const API = "/api/admin/content/portfolio",
  LIST = "/admin/content/portfolio";

/** One piece of finished work: its pictures, what it is, and how it will look on the website. Everything asked for here
 *  shows on the public pages (components/site/Work.jsx). */
export default function WorkForm({ id, initial, published, url, divisions, kinds }) {
  const { busy, run, router } = useAct(),
    toast = useToast(),
    dialogs = useDialogs();
  const [v, setV] = useState(initial),
    [sending, setSending] = useState(false);
  const set = (k) => (x) => setV((p) => ({ ...p, [k]: x }));
  const place = divisions.find((d) => d.value === v.division),
    canPublish = place ? place.canPublish : divisions.some((d) => d.canPublish),
    kind = (kinds[v.division] || []).find((k) => k.value === v.service)?.label || "",
    name = place?.label || "";

  async function save(on) {
    if (!v.division) return toast.error("Choose the division first.");
    const problem = on ? workProblem(v) : v.title.trim() ? "" : "Give it a name first.";
    if (problem) return toast.error(problem);
    const said = on
      ? published
        ? "Saved. The website shows it now."
        : "Published. The website shows it now."
      : published
        ? "Taken off the website. It is a draft now."
        : "Draft saved.";
    const r = await run(
      () => post(API, { id: id === "new" ? undefined : id, data: { ...v, title: v.title.trim(), published: on } }),
      said
    );
    if (r?.id && id === "new") router.replace(`${LIST}/${r.id}`);
  }
  async function remove() {
    const sure = await dialogs.confirm({
      title: "Delete this work?",
      message: published
        ? "It leaves the website too. This cannot be undone. To keep it for later, take it off the website instead."
        : "This cannot be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (sure && (await run(() => post(API, { action: "delete", id }), "Deleted."))) router.replace(LIST);
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6 rounded-card bg-card p-5 shadow-sm sm:p-8">
        <PicturePicker
          label="Pictures"
          hint="The first is the cover. Tap another to make it the cover. Never use one that shows a phone number or a private person’s name."
          folder="portfolio"
          cover="Cover"
          max={MAX_WORK_PICTURES}
          value={v.images}
          onChange={set("images")}
          onBusy={setSending}
        />
        <Field label="Name of the work" required>
          {(p) => (
            <TextInput
              {...p}
              value={v.title}
              placeholder="Gift boxes for a naming ceremony"
              onChange={(e) => set("title")(e.target.value)}
            />
          )}
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Division" required>
            {(p) => (
              <Select
                {...p}
                value={v.division}
                onChange={(division) => setV((x) => ({ ...x, division, service: "" }))}
                options={divisions}
                placeholder="Choose a division"
                ariaLabel="Division"
              />
            )}
          </Field>
          {kinds[v.division] && (
            <Field label="Kind of work">
              {(p) => (
                <Select
                  {...p}
                  value={v.service}
                  onChange={set("service")}
                  options={kinds[v.division]}
                  placeholder="Choose one"
                  ariaLabel="Kind of work"
                />
              )}
            </Field>
          )}
        </div>
        <Field label="About it" hint="What you made, the material, the size or how many. Leave prices out.">
          {(p) => (
            <Textarea {...p} rows={5} value={v.description} onChange={(e) => set("description")(e.target.value)} />
          )}
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Customer" hint="Only if they agreed to be named.">
            {(p) => <TextInput {...p} value={v.client} onChange={(e) => set("client")(e.target.value)} />}
          </Field>
          <Field label="Finished on" hint="The website shows the month.">
            {(p) => <DatePicker {...p} value={v.date} onChange={set("date")} ariaLabel="Finished on" />}
          </Field>
        </div>
        <Switch
          checked={v.featured}
          onChange={set("featured")}
          label={
            <span>
              <span className="block font-medium">
                {!v.division || v.division === "group" ? "Show it first" : `Show it on the ${name} home page`}
              </span>
              <span className="block text-sm text-muted">
                {!v.division || v.division === "group"
                  ? "Before the other work on the page."
                  : "It also comes first on the Our work page."}
              </span>
            </span>
          }
        />
        <div className="space-y-3 border-t border-line pt-6">
          <div className="flex flex-wrap gap-3">
            {canPublish && (
              <Button loading={busy} disabled={busy || sending} onClick={() => save(true)}>
                {published ? "Save changes" : "Publish"}
              </Button>
            )}
            <Button variant={canPublish ? "outline" : "primary"} disabled={busy || sending} onClick={() => save(false)}>
              {published && canPublish ? "Take off the website" : "Save as draft"}
            </Button>
            {id !== "new" && canPublish && (
              <Button variant="danger" disabled={busy} onClick={remove}>
                Delete
              </Button>
            )}
          </div>
          {!canPublish && (
            <p className="text-sm text-muted">
              {published
                ? "Your change is saved as a draft, so this leaves the website until someone who can publish puts it back."
                : "You can save drafts. Someone who can publish puts them on the website."}
            </p>
          )}
        </div>
      </div>

      <aside className="rounded-card bg-card p-5 shadow-sm lg:sticky lg:top-6" aria-label="How it looks on the website">
        <h2 className="mb-4 !text-[17px] !font-semibold">How it looks on the website</h2>
        <div data-world={v.division || "group"}>
          <WorkCard
            still
            showDivision
            w={{
              title: v.title.trim() || "Name of the work",
              division: v.division || "group",
              kind,
              images: v.images,
            }}
          />
          <dl className="mt-4 space-y-3 border-t border-line pt-4 text-[15px]">
            {[
              ["About it", v.description],
              ["Customer", v.client],
              ["Finished", workMonth(Date.parse(v.date))],
            ].map(([t, x]) => (
              <div key={t}>
                <dt className="text-sm text-muted">{t}</dt>
                <dd className={x ? "whitespace-pre-line break-words" : "text-muted"}>{x || "Not shown"}</dd>
              </div>
            ))}
          </dl>
        </div>
        {url && (
          <Button href={url} target="_blank" variant="outline" block className="mt-5">
            See it on the website
          </Button>
        )}
      </aside>
    </div>
  );
}
