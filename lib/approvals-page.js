import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { evaluateApproval } from "@/lib/core/approvals.js";
import { naira, fmtDate } from "@/lib/format";
import { divisions } from "@/lib/content";

const DIV = Object.fromEntries([...divisions.map((d) => [d.slug, d.name.replace("Zulhaco ", "")]), ["group", "Group"]]);

/**
 * Quotes waiting for this person's approval, oldest first, ready to show (website page and /api/app/approvals).
 * Returns null when the person approves nothing.
 */
export async function loadApprovals(staff) {
  if (staff.director !== true && !can(staff, "quotes:approve") && !can(staff, "quotes:approve_executive")) return null;
  const [s, ds] = await Promise.all([
    db().collection("quotes").where("status", "==", "pending_approval").limit(200).get(),
    db().collection("staff").where("director", "==", true).get(),
  ]);
  const activeDirectors = ds.docs.filter((d) => d.data().active !== false).length;
  return s.docs
    .map(snap)
    .map((q) => ({
      q,
      chk: evaluateApproval({ quote: q, actor: staff, activeDirectors }),
    }))
    .filter(({ q, chk }) => chk.ok || (q.approvals || []).some((a) => a.uid === staff.uid))
    .sort((a, b) => (a.q.createdAt || 0) - (b.q.createdAt || 0))
    .map(({ q, chk }) => {
      const got = (q.approvals || []).length;
      return {
        id: q.id,
        ref: q.ref,
        requestId: q.requestId,
        canOpen: can(staff, "requests:view", q.division),
        divisionLabel: DIV[q.division] || q.division,
        line: `Version ${q.version} by ${q.createdByName} · ${fmtDate(q.createdAt)}${
          got ? ` · approved by ${q.approvals.map((a) => a.name).join(", ")}` : ""
        }`,
        total: naira(q.total),
        items: (q.items || []).map((it) => ({
          description: it.description,
          qty: it.qty,
          amount: naira(it.qty * it.unitPrice),
        })),
        notes: q.notes || "",
        override:
          q.overrideNeed && q.overrideNeed !== "none"
            ? q.overrideNeed === "both"
              ? `Priced below the lowest price. Both directors must approve. Reason: ${q.overrideReason || "none given"}`
              : "Priced below the list price. A director must approve."
            : null,
        ok: !!chk.ok,
        completes: !!chk.completes,
        reason: chk.ok ? "" : chk.reason || "",
      };
    });
}
