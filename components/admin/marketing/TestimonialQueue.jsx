"use client";
import { post } from "@/lib/api-client";
import { Button, Badge, EmptyState, Icon } from "@/components/ui/core";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

export default function TestimonialQueue({ items, canEdit, divisionNames }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const act = (id, action, msg) => run(() => post("/api/admin/marketing/testimonials", { id, action }), msg);
  const pending = items.filter((t) => t.status === "pending"),
    rest = items.filter((t) => t.status !== "pending");
  const Card = ({ t, actions }) => (
    <li data-world={t.division} className="space-y-3 rounded-card bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-0.5 text-primary" aria-label={`${t.rating} out of 5`}>
          {Array.from({ length: t.rating }).map((_, n) => (
            <Icon key={n} name="star" size={18} className="fill-current" />
          ))}
        </div>
        <Badge tone={t.status === "approved" ? "success" : t.status === "rejected" ? "danger" : "warning"} dot>
          {t.status}
        </Badge>
      </div>
      <p className="text-lg">“{t.text}”</p>
      <p className="text-sm text-muted">
        {t.name ? `${t.name} · ` : "Name hidden · "}
        {divisionNames[t.division] || t.division} · {t.ref}
      </p>
      {canEdit && <div className="flex flex-wrap gap-2">{actions}</div>}
    </li>
  );
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 !text-[1.0625rem] !font-semibold">Waiting for review ({pending.length})</h2>
        {pending.length ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {pending.map((t) => (
              <Card
                key={t.id}
                t={t}
                actions={
                  <>
                    <Button
                      size="sm"
                      icon="check"
                      disabled={busy}
                      onClick={() => act(t.id, "approve", "Approved. It now shows on the website.")}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => act(t.id, "reject", "Rejected.")}
                    >
                      Reject
                    </Button>
                  </>
                }
              />
            ))}
          </ul>
        ) : (
          <EmptyState icon="star" title="Nothing to review">
            Customers can leave feedback once their order is complete.
          </EmptyState>
        )}
      </section>
      {rest.length > 0 && (
        <section>
          <h2 className="mb-3 !text-[1.0625rem] !font-semibold">Reviewed</h2>
          <ul className="grid gap-4 lg:grid-cols-2">
            {rest.map((t) => (
              <Card
                key={t.id}
                t={t}
                actions={
                  <>
                    {t.status === "rejected" && (
                      <Button
                        size="sm"
                        variant="soft"
                        disabled={busy}
                        onClick={() => act(t.id, "approve", "Approved.")}
                      >
                        Approve instead
                      </Button>
                    )}
                    {t.status === "approved" && (
                      <Button
                        size="sm"
                        variant="soft"
                        disabled={busy}
                        onClick={() => act(t.id, "reject", "Removed from the website.")}
                      >
                        Remove from site
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await dialogs.confirm({
                            title: "Delete this feedback?",
                            message: "This cannot be undone.",
                            confirmLabel: "Delete",
                            danger: true,
                          })
                        )
                          act(t.id, "delete", "Deleted.");
                      }}
                    >
                      Delete
                    </Button>
                  </>
                }
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
