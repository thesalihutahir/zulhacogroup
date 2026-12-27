"use client";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { IconCircle } from "@/components/ui/app";
import { waLink } from "@/lib/format";
import { useAct } from "./useAct";

const ago = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 60
    ? `${Math.max(m, 1)} min ago`
    : m < 1440
      ? `${Math.round(m / 60)} h ago`
      : `${Math.round(m / 1440)} d ago`;
};

/** Website "call me back" requests waiting for a call. Record one as a request, or dismiss it. */
export default function CallbackLeads({ leads, names }) {
  const { busy, run } = useAct();
  if (!leads.length) return null;
  return (
    <details id="callbacks" className="group rounded-card bg-card p-1.5 shadow-sm">
      <summary className="flex min-h-[66px] cursor-pointer list-none items-center gap-3 rounded-row px-3 py-3 hover:bg-tint/60 [&::-webkit-details-marker]:hidden">
        <IconCircle icon="phone" size={42} className="!bg-warning-bg !text-warning-fg" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug tracking-[-0.01em]">
            {leads.length === 1 ? "1 person wants a call back" : `${leads.length} people want a call back`}
          </span>
          <span className="block text-[13px] leading-snug text-muted">Sent from the website</span>
        </span>
        <Icon name="down" size={16} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <ul className="divide-y divide-line px-3 pb-2">
        {leads.map((l) => (
          <li key={l.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {l.name}
                <span className="font-normal text-muted">
                  {[names[l.division] || l.division, ago(l.createdMs)].filter(Boolean).map((x) => `, ${x}`)}
                </span>
              </p>
              <p className="text-sm">{l.need}</p>
              <p className="text-sm text-muted">
                Prefers {l.contactBy === "whatsapp" ? "WhatsApp" : "a call"}: {l.phone}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {l.contactBy === "whatsapp" ? (
                <Button
                  size="sm"
                  variant="outline"
                  href={waLink(
                    l.phone,
                    `Hello ${l.name.split(" ")[0]}, this is Zulhaco. You asked us to get in touch about: ${l.need}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  icon="whatsapp"
                >
                  WhatsApp
                </Button>
              ) : (
                <Button size="sm" variant="outline" href={`tel:${l.phone}`} icon="phone">
                  Call
                </Button>
              )}
              <Button size="sm" href={`/admin/jobs/new?lead=${l.id}`} icon="plus">
                Make it a job
              </Button>
              <Button
                size="sm"
                variant="ghost"
                loading={busy}
                onClick={() => run(() => post("/api/admin/leads", { id: l.id, action: "dismiss" }), "Dismissed.")}
              >
                Dismiss
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
