import Link from "next/link";
import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { evaluateApproval } from "@/lib/core/approvals.js";
import { naira, fmtDate } from "@/lib/format";
import { divisions } from "@/lib/content";
import ApproveQuote from "@/components/admin/ApproveQuote";

export const dynamic = "force-dynamic";
export const metadata = { title: "Approvals" };
const DIV = Object.fromEntries([...divisions.map((d) => [d.slug, d.name.replace("Zulhaco ", "")]), ["group", "Group"]]);

/** Quotes waiting for this person's approval. Executives approve here without opening the request queue. */
export default async function Approvals() {
  const staff = await requireStaff();
  if (!can(staff, "quotes:approve") && !can(staff, "quotes:approve_executive")) redirect("/admin?denied=1");
  const [s, settings] = await Promise.all([
    db().collection("quotes").where("status", "==", "pending_approval").limit(200).get(),
    getSettings(),
  ]);
  const rows = s.docs
    .map(snap)
    .map((q) => ({
      q,
      chk: evaluateApproval({ quote: q, division: q.division, actor: staff, settings, map: staff.map }),
    }))
    .filter(({ q, chk }) => chk.ok || (q.approvals || []).some((a) => a.uid === staff.uid))
    .sort((a, b) => (a.q.createdAt || 0) - (b.q.createdAt || 0));
  const openReq = (q) => can(staff, "requests:view", q.division);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Approvals</h1>
        <p className="text-muted">Quotes waiting for your approval, oldest first.</p>
      </div>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map(({ q, chk }) => {
            const need = q.total > Number(settings.quoteTier1Limit ?? 50_000_000) ? 2 : 1;
            const got = (q.approvals || []).length;
            return (
              <li key={q.id} className="rounded-card bg-card p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {openReq(q) ? (
                        <Link href={`/admin/requests/${q.requestId}`} className="underline">
                          {q.ref}
                        </Link>
                      ) : (
                        q.ref
                      )}
                      <span className="ml-2 text-sm font-normal text-muted">{DIV[q.division] || q.division}</span>
                    </p>
                    <p className="text-sm text-muted">
                      Version {q.version} by {q.createdByName} · {fmtDate(q.createdAt)} · {got} of {need} approvals
                      {got ? ` (${q.approvals.map((a) => a.name).join(", ")})` : ""}
                    </p>
                  </div>
                  <p className="text-lg font-semibold tabular-nums">{naira(q.total)}</p>
                </div>
                <ul className="mt-3 divide-y divide-ink/10 text-sm">
                  {(q.items || []).map((it, i) => (
                    <li key={i} className="flex justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        {it.description} <span className="text-muted">× {it.qty}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{naira(it.qty * it.unitPrice)}</span>
                    </li>
                  ))}
                </ul>
                {q.notes && <p className="mt-2 text-sm text-muted">{q.notes}</p>}
                {q.overrideNeed && q.overrideNeed !== "none" && (
                  <p className="mt-2 rounded-row bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                    {q.overrideNeed === "both"
                      ? `Priced below the lowest price. Both directors must approve. Reason: ${q.overrideReason || "none given"}`
                      : "Priced below the list price. A director must approve."}
                  </p>
                )}
                <div className="mt-3">
                  {chk.ok ? (
                    <ApproveQuote id={q.id} completes={chk.completes} />
                  ) : (
                    <p className="text-sm text-muted">{chk.reason}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-card bg-card p-5 text-muted shadow-sm">Nothing is waiting for your approval.</p>
      )}
    </div>
  );
}
