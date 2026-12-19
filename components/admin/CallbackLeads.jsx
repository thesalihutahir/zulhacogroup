"use client";
import { post } from "@/lib/api-client";
import { Button, Badge } from "@/components/ui/core";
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
    <section id="callbacks" className="space-y-3 rounded-card bg-card p-5 shadow-sm">
      <div>
        <h2 className="!text-[1.0625rem] !font-semibold">
          Call-back requests{" "}
          <Badge tone="warning" className="ml-1">
            {leads.length}
          </Badge>
        </h2>
        <p className="text-sm text-muted">
          From the website. Call or message them, then record what they need as a request. Unhandled ones are deleted
          after 30 days.
        </p>
      </div>
      <ul className="divide-y divide-line">
        {leads.map((l) => (
          <li key={l.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {l.name}{" "}
                <span className="text-sm font-normal text-muted">
                  · {names[l.division] || l.division} · {ago(l.createdMs)}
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
              <Button size="sm" href={`/admin/requests/new?lead=${l.id}`} icon="plus">
                Record as request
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
    </section>
  );
}
