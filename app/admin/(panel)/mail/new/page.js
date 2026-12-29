import { requireStaff } from "@/lib/session";
import { loadDraft, sendersFor } from "@/lib/mail-send";
import PageHead from "@/components/shell/PageHead";
import Waiting from "@/components/admin/mail/Waiting";
import Writer from "@/components/admin/mail/Writer";
import { EmptyState } from "@/components/ui/core";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "New email" };
const one = (v) => (typeof v === "string" ? v.slice(0, 300) : "");

/** ?draft=… goes on with one that was kept; ?box, to: where to start. ?scope: the inbox to go back to. */
export default async function NewMail({ searchParams }) {
  const staff = await requireStaff("mail:open"),
    q = await searchParams;
  const [all, draft] = await Promise.all([sendersFor(staff), q.draft ? loadDraft(staff, one(q.draft)) : null]);
  if (draft?.thread && !draft.sendMs) redirect(`/admin/mail/${draft.box}/${draft.thread}`); // an answer is written in its conversation
  const company = q.scope === "company",
    // From Company Inbox, a shared address first.
    senders = company ? [...all].sort((a, b) => b.company - a.company) : all;
  const home = draft
    ? `/admin/mail/${all.find((b) => b.id === draft.box)?.company ? "company" : "mine"}`
    : company || q.scope === "mine"
      ? `/admin/mail/${q.scope}`
      : "/admin/mail";
  return (
    <div className="max-w-[860px]">
      <PageHead
        title={draft?.sendMs ? "Send later" : draft?.forwards ? "Forward" : "New email"}
        back={home}
        backOnWide
      />
      {q.draft && !draft && <p className="mb-4 px-1 text-muted">That draft was sent or deleted.</p>}
      {draft?.sendMs ? (
        <Waiting draft={draft} home={home} />
      ) : senders.length ? (
        <Writer
          key={draft?.id || "new"}
          senders={senders}
          box={one(q.box)}
          to={one(q.to)}
          draft={draft || undefined}
          home={home}
        />
      ) : (
        <EmptyState icon="mail" title="No address yet">
          None of the company’s addresses is yours to use.
        </EmptyState>
      )}
    </div>
  );
}
