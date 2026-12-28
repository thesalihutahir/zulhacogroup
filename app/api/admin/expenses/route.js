import { z } from "zod";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, siteUrl } from "@/lib/api";
import { can, visibleDivisions } from "@/lib/rbac";
import { DIVISION_CODES, EXPENSE_CATEGORIES, AID_FUNDS } from "@/lib/constants";
import { getSettings } from "@/lib/settings";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { addJournal, assertPeriodOpen } from "@/lib/ledger";
import { expensePaid, toMinor } from "@/lib/core/ledger.js";
import { esc, naira } from "@/lib/format";
import { idempotent } from "@/lib/idempotency";
import { evaluateSpend, withinOwnLimit } from "@/lib/core/approvals.js";
import { spendDivision } from "@/lib/core/spend.js";
import { keepBill } from "@/lib/bills";

const activeDirectors = async () =>
  (await db().collection("staff").where("director", "==", true).get()).docs.filter((d) => d.data().active !== false)
    .length;

const submit = z.object({
  division: z
    .string()
    .refine((d) => d in DIVISION_CODES)
    .optional(),
  category: z.string().refine((c) => EXPENSE_CATEGORIES.includes(c)),
  description: z.string().trim().min(3).max(400),
  amount: z.number().positive().max(1e12),
  vendor: z.string().max(120).optional().default(""),
  fund: z.enum(AID_FUNDS).optional().nullable(),
  neededBy: z.string().max(10).optional().nullable(),
  // Where the money already came from; empty when nothing is paid yet and the person is asking first.
  paidFrom: z.enum(["", "cash", "transfer", "jaiz"]).optional().default(""),
  bill: z.object({ path: z.string().max(400), name: z.string().max(200) }).nullish(),
});

const paidEntry = (x, id, method) => ({
  id: `expense-${id}`,
  memo: `Expense: ${x.description}`,
  source: { type: "expense", id, ref: x.category },
  lines: expensePaid({ division: x.division, category: x.category, amount: toMinor(x.amount), method }),
});
/** Puts an approved expense in the books and marks it paid, together: a retry can't post twice or leave them out of step. */
async function settle(ref, x, { from, method, reference = "", who, extra = {}, steps = [] }) {
  await assertPeriodOpen();
  await db().runTransaction(async (tx) => {
    const cur = await tx.get(ref),
      entry = paidEntry(x, x.id, method),
      posted = (await tx.get(db().collection("journals").doc(entry.id))).exists;
    if (cur.data().status !== from) throw new Error("This expense has already been decided.");
    if (!posted) addJournal(tx, { ...entry, by: who });
    tx.update(ref, {
      ...extra,
      status: "paid",
      paidBy: who,
      paidAt: FieldValue.serverTimestamp(),
      paymentMethod: method,
      paymentRef: reference,
      history: FieldValue.arrayUnion(...steps, { at: Date.now(), by: who, to: "paid" }),
    });
  });
}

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
    const { bill, ...e } = p.data;
    e.division ||= spendDivision(e.category, visibleDivisions(me, "finance:expenses_submit"));
    if (!can(me, "finance:expenses_submit", e.division))
      return bad("You cannot submit expenses for this division.", 403);
    const s = await getSettings(),
      ref = db().collection("expenses").doc(),
      // Already paid, and small enough for this person to spend on their own: straight into the books.
      done = !!e.paidFrom && withinOwnLimit(e, me, { activeDirectors: await activeDirectors(), limits: s.spendLimits });
    let kept;
    try {
      if (done) await assertPeriodOpen();
      kept = await keepBill(me, "expense", ref.id, bill);
    } catch (err) {
      return bad(err.message);
    }
    const doc = {
      ...e,
      bill: kept,
      fund: e.division === "aid" ? e.fund || "General" : null,
      neededBy: e.neededBy || null,
      status: done ? "paid" : "pending",
      submittedBy: me.uid,
      submittedByName: who,
      createdAt: FieldValue.serverTimestamp(),
      createdMs: now,
      history: [{ at: now, by: who, to: done ? "paid" : "pending" }],
      ...(done ? { paidBy: who, paidAt: FieldValue.serverTimestamp(), paymentMethod: e.paidFrom, ownLimit: true } : {}),
    };
    if (done) {
      const batch = db().batch();
      batch.create(ref, doc);
      addJournal(batch, { ...paidEntry(e, ref.id, e.paidFrom), by: who });
      await batch.commit();
      await audit(me, "expense.paid", { id: ref.id, label: e.description }, { amount: e.amount });
      return json({ ok: true, id: ref.id, paid: true, message: `${naira(e.amount)} recorded.` });
    }
    await ref.set(doc);
    await sendEmail({
      to: s.notifyEmails,
      event: "expense.submitted",
      subject: `Expense awaiting approval: ${naira(e.amount)}`,
      html: wrap(
        "An expense needs approval",
        `<p>${esc(who)} ${e.paidFrom ? "paid" : "requested"} ${naira(e.amount)} for ${esc(e.description)}.</p>${button(`${siteUrl()}/admin/finance/expenses`, "Review expenses")}`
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
    return json({ ok: true, id: ref.id, message: "Saved. It is waiting for a director." });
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
        {
          title: `Second director needed: ${naira(x.amount)}`,
          body: x.description,
          href: "/admin/finance/expenses",
          type: "approval",
        },
        { excludeUid: me.uid }
      );
      await audit(me, "expense.approve_partial", { id: x.id, label: x.description }, { amount: x.amount });
      return json({
        ok: true,
        waiting: true,
        message: "Your approval is recorded. The other director must approve too.",
      });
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
    const decision = {
        ...(to === "approved" ? { approvals: FieldValue.arrayUnion(approval) } : {}),
        decidedBy: who,
        decidedAt: FieldValue.serverTimestamp(),
        decisionNote: String(b.note || "").slice(0, 300),
      },
      step = { at: now, by: who, to, note: String(b.note || "").slice(0, 300) };
    if (to === "approved" && x.paidFrom) {
      // It was paid before it was approved, so the yes is what puts it in the books.
      try {
        await settle(d.ref, x, { from: "pending", method: x.paidFrom, who, extra: decision, steps: [step] });
      } catch (err) {
        return bad(err.message);
      }
    } else await d.ref.update({ ...decision, status: to, history: FieldValue.arrayUnion(step) });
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
    try {
      await settle(d.ref, x, { from: "approved", method, reference: String(b.reference || "").slice(0, 100), who });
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
