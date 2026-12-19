"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { slugify, naira } from "@/lib/format";
import { Button, Badge, EmptyState, Icon } from "@/components/ui/core";
import { Drawer } from "@/components/ui/overlay";
import { Field, TextInput, Textarea, Select, DatePicker, Switch } from "@/components/ui/forms";
import { useToast, useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

const CHANNELS = ["WhatsApp", "Instagram", "Facebook", "TikTok", "Email", "Flyer or print", "Event", "Other"].map(
  (c) => ({ value: c, label: c })
);
const blank = (division) => ({
  isNew: true,
  name: "",
  code: "",
  division,
  channel: "WhatsApp",
  startsAt: "",
  endsAt: "",
  notes: "",
  active: true,
});

export default function CampaignManager({ campaigns, divisions, siteUrl, canEdit }) {
  const { busy, run } = useAct(),
    toast = useToast(),
    dialogs = useDialogs();
  const [f, setF] = useState(null);
  const set = (patch) => setF({ ...f, ...patch });
  const link = (c) => `${siteUrl}/?c=${c.code}&utm_source=${slugify(c.channel)}&utm_campaign=${c.code}`;
  // A QR for printed flyers. Scans are counted under this campaign as "flyer" visits.
  const flyerQr = async (c) => {
    const { default: QRCode } = await import("qrcode");
    const url = `${siteUrl}/?c=${c.code}&utm_source=flyer&utm_medium=print&utm_campaign=${c.code}`;
    const svg = await QRCode.toString(url, {
      type: "svg",
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0C1D32", light: "#FFFFFF" },
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    a.download = `qr-${c.code}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast.success("QR code saved. Put it on the flyer.");
  };
  const copy = (c) => {
    navigator.clipboard?.writeText(link(c));
    toast.success("Campaign link copied.");
  };
  const save = async () => {
    if (
      await run(
        () => post("/api/admin/marketing/campaigns", { ...f, startsAt: f.startsAt || null, endsAt: f.endsAt || null }),
        "Campaign saved."
      )
    )
      setF(null);
  };
  const del = async () => {
    if (
      (await dialogs.confirm({
        title: `Delete “${f.name}”?`,
        message: "Past requests keep their source. This only removes the campaign.",
        confirmLabel: "Delete",
        danger: true,
      })) &&
      (await run(() => post("/api/admin/marketing/campaigns", { action: "delete", code: f.code }), "Campaign deleted."))
    )
      setF(null);
  };
  return (
    <div className="space-y-5">
      {canEdit && (
        <div className="flex justify-end">
          <Button icon="plus" size="sm" onClick={() => setF(blank(divisions[0]?.slug || "group"))}>
            New campaign
          </Button>
        </div>
      )}
      {campaigns.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {campaigns.map((c) => (
            <li key={c.code} data-world={c.division} className="space-y-3 rounded-card bg-card p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="mb-2 block h-1 w-8 rounded-full bg-primary" />
                  <p className="text-lg">{c.name}</p>
                  <p className="text-sm text-muted">
                    {c.channel} · code {c.code}
                    {c.startsAt ? ` · ${c.startsAt}${c.endsAt ? ` to ${c.endsAt}` : ""}` : ""}
                  </p>
                </div>
                <Badge tone={c.active ? "success" : "neutral"} dot>
                  {c.active ? "Active" : "Ended"}
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-panel/60 p-3">
                  <p className="text-2xl">{c.requests}</p>
                  <p className="text-xs text-muted">Requests</p>
                </div>
                <div className="rounded-2xl bg-panel/60 p-3">
                  <p className="text-2xl">{c.won}</p>
                  <p className="text-xs text-muted">Won</p>
                </div>
                <div className="rounded-2xl bg-panel/60 p-3">
                  <p className="text-lg">{naira(c.value)}</p>
                  <p className="text-xs text-muted">Order value</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="soft" icon="file" onClick={() => copy(c)}>
                  Copy link
                </Button>
                <Button size="sm" variant="soft" icon="qr" onClick={() => flyerQr(c)}>
                  Flyer QR code
                </Button>
                {canEdit && (
                  <Button size="sm" variant="outline" onClick={() => setF({ ...c, isNew: false })}>
                    Edit
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="megaphone" title="No campaigns yet">
          Create a campaign to get a trackable link for a post, flyer or message.
        </EmptyState>
      )}
      <Drawer
        open={!!f}
        onClose={() => setF(null)}
        title={f?.isNew ? "New campaign" : "Edit campaign"}
        footer={
          f && (
            <>
              {!f.isNew && (
                <Button variant="danger" size="sm" onClick={del}>
                  Delete
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setF(null)}>
                Cancel
              </Button>
              <Button size="sm" loading={busy} onClick={save}>
                Save
              </Button>
            </>
          )
        }
      >
        {f && (
          <div className="space-y-4">
            <Field label="Campaign name" required>
              {(p) => (
                <TextInput
                  {...p}
                  value={f.name}
                  onChange={(e) =>
                    set({ name: e.target.value, ...(f.isNew ? { code: slugify(e.target.value).slice(0, 30) } : {}) })
                  }
                />
              )}
            </Field>
            <Field label="Code" hint="Used in the tracking link. Cannot be changed later.">
              {(p) => (
                <TextInput
                  {...p}
                  value={f.code}
                  disabled={!f.isNew}
                  onChange={(e) => set({ code: slugify(e.target.value).slice(0, 30) })}
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Division">
                {(p) => (
                  <Select
                    {...p}
                    value={f.division}
                    onChange={(v) => set({ division: v })}
                    ariaLabel="Division"
                    options={[
                      ...divisions.map((d) => ({ value: d.slug, label: d.name })),
                      { value: "group", label: "Group" },
                    ]}
                  />
                )}
              </Field>
              <Field label="Channel">
                {(p) => (
                  <Select
                    {...p}
                    value={f.channel}
                    onChange={(v) => set({ channel: v })}
                    ariaLabel="Channel"
                    options={CHANNELS}
                  />
                )}
              </Field>
              <Field label="Starts">
                {(p) => <DatePicker {...p} value={f.startsAt || ""} onChange={(v) => set({ startsAt: v })} />}
              </Field>
              <Field label="Ends">
                {(p) => <DatePicker {...p} value={f.endsAt || ""} onChange={(v) => set({ endsAt: v })} />}
              </Field>
            </div>
            <Field label="Notes">
              {(p) => (
                <Textarea {...p} rows={3} value={f.notes || ""} onChange={(e) => set({ notes: e.target.value })} />
              )}
            </Field>
            <Switch checked={f.active} onChange={(v) => set({ active: v })} label={f.active ? "Active" : "Ended"} />
          </div>
        )}
      </Drawer>
    </div>
  );
}
