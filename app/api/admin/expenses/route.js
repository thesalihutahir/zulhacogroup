import { z } from "zod";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, siteUrl } from "@/lib/api";
import { can } from "@/lib/rbac";
import { DIVISION_CODES, EXPENSE_CATEGORIES, AID_FUNDS } from "@/lib/constants";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { addJournal, assertPeriodOpen } from "@/lib/ledger";
import { expensePaid, toMinor } from "@/lib/core/ledger.js";
import { esc, naira } from "@/lib/format";
import { idempotent } from "@/lib/idempotency";
import { evaluateSpend } from "@/lib/core/approvals.js";

const activeDirectors = async () =>
  (await db().collection("staff").where("director", "==", true).get()).docs.filter((d) => d.data().active !== false)
    .length;

const submit = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES),
  category: z.string().refine((c) => EXPENSE_CATEGORIES.includes(c)),
  description: z.string().min(3).max(400),
  amount: z.number().positive().max(1e12),
  vendor: z.string().max(120).optional().default(""),
  fund: z.enum(AID_FUNDS).optional().nullable(),
  neededBy: z.string().max(10).optional().nullable(),
});

async function handlePOST(req) {
  const b = await readJson(req);
  const g = await staffGuard("finance:expenses_submit");
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    now = Date.now();

  if (b?.action === "submit") {
    const p = submit.safeParse(b.expense);
    if (!p.success) return bad("Check the expense details.");
    const e = p.data;
    if (!can(me, "finance:expenses_submit", e.division))
      return bad("You cannot submit expenses for this division.", 403);
    const ref = await db()
      .collection("expenses")
      .add({
        ...e,
        fund: e.division === "aid" ? e.fund || "General" : null,
        neededBy: e.neededBy || null,
        status: "pending",
        submittedBy: me.uid,
        submittedByName: who,
        createdAt: FieldValue.serverTimestamp(),
        createdMs: now,
        history: [{ at: now, by: who, to: "pending" }],
      });
    const s = await getSettings();
    await sendEmail({
      to: s.notifyEmails,
      event: "expense.submitted",
      subject: `Expense awaiting approval: ${naira(e.amount)}`,
      html: wrap(
        "An expense needs approval",
        `<p>${esc(who)} requested ${naira(e.amount)} for ${esc(e.description)}.</p>${button(`${siteUrl()}/admin/finance/expenses`, "Review expenses")}`
      ),
    });
    await notifyCapability(
      "finance:expenses_approve",
      null,
      {
        title: `Expense to approve: ${naira(e.amount)}`,
        body: e.description,
        href: "/admin/finance/expenses",
        type: "approval",
      },
      { excludeUid: me.uid }
    );
    await audit(me, "expense.submit", { id: ref.id, label: e.description }, { amount: e.amount });
    return json({ ok: true, id: ref.id });
  }

  const d = await db()
    .collection("expenses")
    .doc(String(b?.id || ""))
    .get();
  if (!d.exists) return bad("Expense not found", 404);
  const x = snap(d);

  if (b.action === "approve" || b.action === "reject") {
    if (x.status !== "pending") return bad("This expense has already been decided.");
    const dirs = await activeDirectors();
    const settings = await getSettings();
    const chk = evaluateSpend({
      expense: x,
      actor: me,
      activeDirectors: dirs,
      limits: settings.spendLimits,
      canApprove: can(me, "finance:expenses_approve", x.division),
    });
    // Anyone who could approve may also turn it down.
    if (!chk.ok) return bad(chk.reason, 403);
    const approval = { uid: me.uid, name: who, director: me.director === true, at: now };
    if (b.action === "approve" && !chk.completes) {
      await d.ref.update({
        approvals: FieldValue.arrayUnion(approval),
        history: FieldValue.arrayUnion({ at: now, by: who, to: "pending", note: "First director approval" }),
      });
      await notifyCapability(
        "finance:expenses_approve",
        null,
        { title: `Second director needed: ${naira(x.amount)}`, body: x.description, href: "/admin/finance/expenses", type: "approval" },
        { excludeUid: me.uid }
      );
      await audit(me, "expense.approve_partial", { id: x.id, label: x.description }, { amount: x.amount });
      return json({ ok: true, waiting: true, message: "Your approval is recorded. The other director must approve too." });
    }
    const to = b.action === "approve" ? "approved" : "rejected";
    if (to === "approved" && chk.step === "cfo") {
      // The CFO approves; the CEO is told.
      const ceos = (await db().collection("staff").where("active", "==", true).get()).docs.filter((s) =>
        (s.data().assignments || []).some((a) => a.roleId === "ceo")
      );
      for (const c of ceos)
        if (c.id !== me.uid)
          await notifyUser(c.id, {
            title: `CFO approved ${naira(x.amount)}`,
            body: x.description,
            href: "/admin/finance/expenses",
            type: "money",
          });
    }
    await d.ref.update({
      ...(to === "approved" ? { approvals: FieldValue.arrayUnion(approval) } : {}),
      status: to,
      decidedBy: who,
      decidedAt: FieldValue.serverTimestamp(),
      decisionNote: String(b.note || "").slice(0, 300),
      history: FieldValue.arrayUnion({ at: now, by: who, to, note: String(b.note || "").slice(0, 300) }),
    });
    await notifyUser(x.submittedBy, {
      title: `Your expense was ${to}`,
      body: x.description,
      href: "/admin/finance/expenses",
      type: "money",
    });
    await audit(me, `expense.${to}`, { id: x.id, label: x.description }, { amount: x.amount });
    return json({ ok: true });
  }
  if (b.action === "paid") {
    if (!can(me, "finance:expenses_approve", x.division) && !can(me, "payments:record", x.division))
      return bad("You cannot record payments for this division.", 403);
    if (x.status !== "approved") return bad("Only approved expenses can be marked as paid.");
    const method = String(b.method || "transfer").slice(0, 20);
    // Money leaves the Jaiz reserve account only with both directors' approval.
    if (method === "jaiz" && (await activeDirectors()) >= 2 && (x.approvals || []).filter((a) => a.director).length < 2)
      return bad("Paying from the Jaiz account needs both directors' approval on this expense.", 403);
    // journal and status in one transaction: a retry after a failure can't post twice or leave them out of step
    try {
      await assertPeriodOpen();
      await db().runTransaction(async (tx) => {
        const cur = await tx.get(d.ref),
          jref = db().collection("journals").doc(`expense-${x.id}`),
          posted = (await tx.get(jref)).exists;
        if (cur.data().status !== "approved") throw new Error("Only approved expenses can be marked as paid.");
        if (!posted)
          addJournal(tx, {
            id: jref.id,
            memo: `Expense: ${x.description}`,
            source: { type: "expense", id: x.id, ref: x.category },
            lines: expensePaid({ division: x.division, category: x.category, amount: toMinor(x.amount), method }),
            by: who,
          });
        tx.update(d.ref, {
          status: "paid",
          paidBy: who,
          paidAt: FieldValue.serverTimestamp(),
          paymentMethod: String(b.method || "transfer").slice(0, 20),
          paymentRef: String(b.reference || "").slice(0, 100),
          history: FieldValue.arrayUnion({ at: now, by: who, to: "paid" }),
        });
      });
    } catch (e) {
      return bad(e.message);
    }
    await audit(me, "expense.paid", { id: x.id, label: x.description }, { amount: x.amount });
    return json({ ok: true });
  }
  if (b.action === "delete") {
    if (x.submittedBy !== me.uid || x.status !== "pending")
      return bad("Only your own pending requests can be withdrawn.", 403);
    await d.ref.delete();
    await audit(me, "expense.withdraw", { id: x.id });
    return json({ ok: true });
  }
  return bad("Unknown action");
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "expenses");
