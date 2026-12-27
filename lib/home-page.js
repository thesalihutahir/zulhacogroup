import "server-only";
import { can } from "@/lib/rbac";
import { isSystemAccount } from "@/lib/core/roles.js";
import { isOpen, today } from "@/lib/core/jobs-list.js";
import { loadJobs } from "@/lib/jobs-page";
import { loadNeeds } from "@/lib/needs";
import { loadTotals } from "@/lib/money-page";
import { cashInBox } from "@/lib/cash";
import { naira } from "@/lib/format";

const inDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const sum = (rows) => rows.reduce((s, r) => s + (r.owed || 0), 0);

/**
 * Home (approved 27 Dec 2026). `kind`: "company" = the money total first, for people who see the whole company's
 * books; "desk" = the four front desk buttons; "work" = the jobs being designed and printed; "system" = the
 * technical account.
 */
export async function loadHome(staff) {
  if (isSystemAccount(staff)) return { kind: "system" };
  const seesJobs = can(staff, "requests:view") || can(staff, "orders:view");
  const [totals, needs, list] = await Promise.all([
    loadTotals(staff),
    loadNeeds(staff),
    seesJobs ? loadJobs(staff) : { rows: [], leads: [], canCreate: false, canHandOver: false },
  ]);
  const open = list.rows.filter(isOpen),
    at = (...steps) => open.filter((r) => steps.includes(r.step));
  const desk = !totals && list.canCreate && can(staff, "payments:take");
  const now = today(),
    week = inDays(now, 7);
  const fresh = at("request"),
    ready = at("ready"),
    due = open
      .filter((r) => r.step !== "ready" && /^\d{4}-/.test(r.due) && r.due <= week)
      .sort((a, b) => a.due.localeCompare(b.due)),
    late = due.filter((r) => r.late);
  // Phones show the jobs as three counts; each leads to its own list.
  const counts = [
    fresh.length && {
      icon: "list",
      title: `${fresh.length} new request${fresh.length > 1 ? "s" : ""}`,
      sub: "Waiting for a price",
      href: "/admin/jobs?step=request",
    },
    due.length && {
      icon: "clock",
      tone: late.length ? "danger" : "",
      title: `${due.length} due this week`,
      sub: late.length ? `${late.length} already late` : `Next one is ${due[0].dueLabel}`,
      href: "/admin/jobs",
    },
    ready.length && {
      icon: "check",
      title: `${ready.length} ready to collect`,
      sub: sum(ready) > 0 ? `${ready.length > 1 ? "Owe" : "Owes"} ${naira(sum(ready))}` : "Fully paid",
      href: "/admin/jobs?step=ready",
    },
  ].filter(Boolean);
  const kind = totals ? "company" : desk ? "desk" : "work";
  return {
    kind,
    totals,
    needs,
    counts,
    leads: list.leads.length,
    canCreate: list.canCreate,
    canHandOver: list.canHandOver,
    seesJobs,
    // The front desk sees the box it counts, never the company's total.
    cashBox: kind === "desk" ? await cashInBox() : null,
    findsCustomers: can(staff, "customers:view"),
    openCount: open.length,
    jobs:
      kind === "desk"
        ? at("request", "payment", "ready").slice(0, 6)
        : kind === "work"
          ? [...at("design", "production")].sort((a, b) => (a.due || "9").localeCompare(b.due || "9")).slice(0, 12)
          : open.slice(0, 5),
  };
}
