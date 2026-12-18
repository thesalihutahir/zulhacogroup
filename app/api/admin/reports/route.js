import { z } from "zod";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, siteUrl } from "@/lib/api";
import { can } from "@/lib/rbac";
import { divisionMonthStats } from "@/lib/dash";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { esc } from "@/lib/format";

const schema = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES && d !== "group"),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  action: z.enum(["save", "submit", "review"]),
  comment: z.string().max(4000).optional().default(""),
  reviewComment: z.string().max(4000).optional().default(""),
});

export async function POST(req) {
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the report details.");
  const { division, month, action, comment, reviewComment } = p.data;
  const g = await staffGuard(
    action === "review" ? "reports:review" : "reports:submit",
    action === "review" ? null : division
  );
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    ref = db().collection("reports").doc(`${division}-${month}`),
    cur = await ref.get(),
    status = cur.exists ? cur.data().status : null;
  if (action === "save" || action === "submit") {
    if (status === "submitted" || status === "reviewed") return bad("This report has already been submitted.");
    const patch = { division, month, comment, updatedAt: FieldValue.serverTimestamp(), updatedBy: who };
    if (action === "submit") {
      const stats = await divisionMonthStats(division, month);
      Object.assign(patch, { status: "submitted", stats, submittedBy: who, submittedAt: FieldValue.serverTimestamp() });
      const s = await getSettings();
      await sendEmail({
        to: s.notifyEmails,
        event: "report.submitted",
        subject: `Division report submitted: ${division} ${month}`,
        html: wrap(
          "A division report is ready for review",
          `<p>${esc(who)} submitted the ${esc(division)} report for ${esc(month)}.</p>${button(`${siteUrl()}/admin/reports/${division}/${month}`, "Review the report")}`
        ),
      });
    } else patch.status = status || "draft";
    await ref.set(patch, { merge: true });
    if (action === "submit")
      await notifyCapability(
        "reports:review",
        null,
        {
          title: `Division report submitted: ${division}`,
          body: month,
          href: `/admin/reports/${division}/${month}`,
          type: "approval",
        },
        { excludeUid: me.uid }
      );
    await audit(me, `report.${action}`, { id: ref.id });
    return json({ ok: true });
  }
  if (status !== "submitted") return bad("Only a submitted report can be reviewed.");
  await ref.set(
    { status: "reviewed", reviewComment, reviewedBy: who, reviewedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
  await audit(me, "report.review", { id: ref.id });
  return json({ ok: true });
}
