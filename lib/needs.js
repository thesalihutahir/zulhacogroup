import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { evaluateSpend } from "@/lib/core/approvals.js";
import { canApproveRun, payTitle } from "@/lib/core/payroll.js";
import { lastMonths } from "@/lib/kpis";
import { loadApprovals } from "@/lib/approvals-page";
import { canApproveRefund, canFinishRefund } from "@/lib/refunds";
import { evaluateTransfer } from "@/lib/core/transfers.js";
import { approvalWorld, awaitingTransfers } from "@/lib/transfers";
import { openIssues } from "@/lib/money-issues";
import { checksCash, openCounts } from "@/lib/cash";
import { naira } from "@/lib/format";
import { unreadMail } from "@/lib/mail";

const many = (n, one, more) => (n === 1 ? one : more.replace("#", n));
const quiet = (p, fallback = []) =>
  p.catch((e) => {
    console.error("needs", e.message);
    return fallback;
  });
const all = async (q) => (await q.get()).docs.map(snap);

/**
 * What is waiting for this person's decision, for Home and the menu's numbers. Every query asks only for documents in
 * a waiting state, so it stays small whatever the size of the books.
 */
export async function loadNeeds(staff) {
  const spends = can(staff, "finance:expenses_approve") || staff.director === true,
    pays = can(staff, "payroll:approve"),
    fixes = can(staff, "payments:record"),
    matches = can(staff, "finance:reconcile");
  const [cuts, refunds, expenses, runs, issues, lines, settings, directors, counts] = await Promise.all([
    quiet(loadApprovals(staff)),
    can(staff, "payments:view")
      ? quiet(all(db().collection("refunds").where("status", "==", "awaiting_approval").limit(50)))
      : [],
    spends ? quiet(all(db().collection("expenses").where("status", "==", "pending").limit(100))) : [],
    pays ? quiet(all(db().collection("payrollRuns").where("status", "==", "pending_approval").limit(20))) : [],
    fixes ? quiet(openIssues()) : [],
    matches
      ? quiet(
          Promise.all(
            lastMonths(2).map((m) => all(db().collection("bankLines").where("month", "==", m).limit(500)))
          ).then((x) => x.flat())
        )
      : [],
    getSettings(),
    spends ? quiet(all(db().collection("staff").where("director", "==", true))) : [],
    checksCash(staff) ? quiet(openCounts()) : [],
  ]);
  const sends = spends && can(staff, "finance:expenses_approve") ? await quiet(awaitingTransfers()) : [],
    world = sends.length ? await quiet(approvalWorld(), null) : null;
  const out = [];
  const add = (kind, rows, one, more) => rows.length && out.push({ kind, n: rows.length, ...(rows[1] ? more : one) });

  const vis = visibleDivisions(staff, "payments:view"),
    mine = refunds.filter(
      (r) =>
        (!vis || !r.division || vis.includes(r.division)) && (canApproveRefund(staff, r) || canFinishRefund(staff, r))
    );
  add(
    "refund",
    mine,
    mine[0] && {
      icon: "arrow-out",
      title: `${mine[0].requestedByUid === staff.uid ? "Finish" : "Approve"} ${naira(mine[0].amountKobo / 100)} refund`,
      sub: `Asked by ${mine[0].requestedBy}`,
      href: "/admin/finance/payments",
    },
    { icon: "arrow-out", title: `Approve ${mine.length} refunds`, sub: "To customers", href: "/admin/finance/payments" }
  );

  const toSend = world ? sends.filter((t) => evaluateTransfer({ transfer: t, actor: staff, ...world.opts }).ok) : [];
  add(
    "transfer",
    toSend,
    toSend[0] && {
      icon: "arrow-out",
      title: `${toSend[0].preparedByUid === staff.uid ? "Finish" : "Approve"} ${naira(toSend[0].amountKobo / 100)} transfer`,
      sub: `${toSend[0].to.accountName}, from ${toSend[0].preparedBy}`,
      href: `/admin/money/transfer/${toSend[0].id}`,
    },
    {
      icon: "arrow-out",
      title: `Approve ${toSend.length} transfers`,
      sub: "Money to send",
      href: "/admin/finance/payments",
    }
  );

  const activeDirectors = directors.filter((d) => d.active !== false).length;
  const toSpend = expenses.filter(
    (e) =>
      evaluateSpend({
        expense: e,
        actor: staff,
        activeDirectors,
        limits: settings.spendLimits,
        canApprove: can(staff, "finance:expenses_approve", e.division),
      }).ok
  );
  add(
    "expense",
    toSpend,
    toSpend[0] && {
      icon: "coins",
      title: `Approve ${naira(toSpend[0].amount)} expense`,
      sub: `${toSpend[0].description}, from ${toSpend[0].submittedByName}`,
      href: "/admin/finance/expenses",
    },
    {
      icon: "coins",
      title: `Approve ${toSpend.length} expenses`,
      sub: "Asked by staff",
      href: "/admin/finance/expenses",
    }
  );

  const run = runs.filter((r) => canApproveRun(r, staff.uid).ok);
  add(
    "payroll",
    run,
    run[0] && {
      icon: "users",
      title: `Approve ${payTitle(run[0])}`,
      sub: `${many((run[0].lines || []).length, "1 person", "# people")}, ${naira((run[0].totals?.net || 0) / 100)}`,
      href: `/admin/payroll/${run[0].id}`,
    },
    { icon: "users", title: `Approve ${run.length} pay runs`, sub: "Prepared and waiting", href: "/admin/payroll" }
  );

  const cut = (cuts || []).filter((q) => q.ok);
  add(
    "price",
    cut,
    cut[0] && {
      icon: "quote",
      title: "Check a price cut",
      sub: `${cut[0].ref}, ${cut[0].total}, below the list price`,
      href: "/admin/approvals",
    },
    { icon: "quote", title: `Check ${cut.length} price cuts`, sub: "Below the list price", href: "/admin/approvals" }
  );

  add(
    "issue",
    issues,
    issues[0] && { icon: "alert", title: issues[0].title, sub: "Look into it", href: "/admin/finance/payments" },
    {
      icon: "alert",
      title: `Look into ${issues.length} payments`,
      sub: "Money moved but something did not add up",
      href: "/admin/finance/payments",
    }
  );

  const cash = counts.filter((c) => c.uid !== staff.uid);
  add(
    "cash",
    cash,
    cash[0] && {
      icon: "coins",
      title: `Cash box ${naira(Math.abs(cash[0].diff))} ${cash[0].diff < 0 ? "short" : "over"}`,
      sub: `Counted by ${cash[0].by}`,
      href: "/admin/money/cash",
    },
    {
      icon: "coins",
      title: `Check ${cash.length} cash counts`,
      sub: "They do not match the books",
      href: "/admin/money/cash",
    }
  );

  const bank = lines.filter((l) => !l.matched);
  add(
    "bank",
    bank,
    {
      icon: "bank",
      title: "Match 1 bank payment",
      sub: "From the bank statement",
      href: "/admin/finance/match",
    },
    {
      icon: "bank",
      title: `Match ${bank.length} bank payments`,
      sub: "From the bank statement",
      href: "/admin/finance/match",
    }
  );
  return out;
}

/** The small numbers on the side menu: new requests under Jobs, decisions under Money, emails not read. */
export async function menuCounts(staff) {
  const seesNew = can(staff, "requests:view") && can(staff, "requests:edit"),
    vis = visibleDivisions(staff, "requests:view");
  const [fresh, needs, mail] = await Promise.all([
    seesNew ? quiet(all(db().collection("requests").where("status", "==", "new").limit(50))) : [],
    quiet(loadNeeds(staff)),
    quiet(unreadMail(staff), 0),
  ]);
  return {
    mail,
    jobs: fresh.filter((r) => !vis || vis.includes(r.division) || r.division === "group").length,
    money: needs.reduce((s, x) => s + x.n, 0),
  };
}
