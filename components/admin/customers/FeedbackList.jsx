"use client";
import Link from "@/components/ui/Link";
import { post } from "@/lib/api-client";
import { Button, Badge, EmptyState, Icon } from "@/components/ui/core";
import { useDialogs } from "@/components/ui/feedback";
import { useAct } from "../useAct";

/** What customers said after their job, the ones still to look at first. Buttons only for who may put it on the website. */
export default function FeedbackList({ items, canEdit }) {
  const { busy, run } = useAct(),
    dialogs = useDialogs();
  const act = (t, action, msg) => run(() => post("/api/admin/marketing/testimonials", { id: t.id, action }), msg);
  const remove = async (t) =>
    (await dialogs.confirm({
      title: "Delete this feedback?",
      message: "This cannot be undone.",
      confirmLabel: "Delete",
      danger: true,
    })) && act(t, "delete", "Deleted.");
  const button = (t, label, action, msg, variant) => (
    <Button size="sm" variant={variant} disabled={busy} onClick={() => act(t, action, msg)}>
      {label}
    </Button>
  );
  const card = (t) => (
    <li key={t.id} className="space-y-3 rounded-card bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-0.5" role="img" aria-label={`${t.rating} out of 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Icon key={n} name="star" size={18} className={n <= t.rating ? "text-primary" : "text-line"} />
          ))}
        </div>
        <Badge tone={t.tone} dot>
          {t.statusLabel}
        </Badge>
      </div>
      <p className="break-words text-base">{t.text}</p>
      <p className="text-sm text-muted">
        {t.about}
        {t.job && (
          <>
            {", "}
            <Link href={`/admin/jobs/${t.job}`} className="whitespace-nowrap font-medium text-link underline">
              {t.ref}
            </Link>
          </>
        )}
      </p>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          {t.status !== "approved" &&
            button(
              t,
              "Show on website",
              "approve",
              "It now shows on the website.",
              t.status === "pending" ? undefined : "soft"
            )}
          {t.status === "pending" && button(t, "Keep private", "reject", "Kept private.", "outline")}
          {t.status === "approved" && button(t, "Take off website", "reject", "Taken off the website.", "soft")}
          {t.status !== "pending" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(t)}>
              Delete
            </Button>
          )}
        </div>
      )}
    </li>
  );
  const waiting = items.filter((t) => t.status === "pending"),
    rest = items.filter((t) => t.status !== "pending");
  if (!items.length)
    return (
      <EmptyState icon="star" title="No feedback yet">
        Customers can rate a job once it is finished.
      </EmptyState>
    );
  return (
    <div className="space-y-6">
      {[
        ["Waiting", waiting],
        ["Checked", rest],
      ].map(
        ([title, list]) =>
          list.length > 0 && (
            <section key={title}>
              <h2 className="mb-3 px-1 !text-[19px] !font-bold !tracking-[-0.025em]">{title}</h2>
              <ul className="grid gap-3 lg:grid-cols-2">{list.map(card)}</ul>
            </section>
          )
      )}
    </div>
  );
}
