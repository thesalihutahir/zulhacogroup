import "server-only";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { BOOKS } from "@/lib/core/books.js";
import { booksBlocks, bookDay, kobo, signedKobo } from "@/lib/core/books-view.js";
import { liveBooks, preparedBooks } from "@/lib/books";
import { siteUrl } from "@/lib/api";
import { fingerprint } from "@/lib/verify";

/**
 * Monthly books for one month and scope, as the website page and the app show them.
 * Returns { denied } without finance:reports_view, { off } when Finance is switched off.
 * q: { month, scope } (defaults: this month, the widest scope the person may see).
 */
export async function loadBooksPage(staff, q = {}, { forPaper = false } = {}) {
  if (!can(staff, "finance:reports_view")) return { denied: true };
  if (!moduleOn(await getSettings(), "finance")) return { off: true };
  const vis = visibleDivisions(staff, "finance:reports_view");
  const scopes = [
    ...(vis === null ? [{ value: "group", label: "Group (all divisions)" }] : []),
    ...divisions.filter((d) => vis === null || vis.includes(d.slug)).map((d) => ({ value: d.slug, label: d.name })),
  ];
  const months = lastMonths(18).map((m) => ({ value: m, label: monthLabel(m) }));
  const month = months.some((m) => m.value === q.month) ? q.month : months[0].value;
  const scope = scopes.some((s) => s.value === q.scope) ? q.scope : scopes[0].value;
  const frozen = await preparedBooks(month, scope);
  const b = frozen?.detailKept ? frozen.pack : await liveBooks(month, scope);
  const check = frozen ? fingerprint(frozen.pack || frozen) : null;
  const preparedText = frozen ? `${bookDay(frozen.preparedMs)} by ${frozen.preparedBy}` : null;
  const pm = b.profitMonth;
  if (forPaper)
    return {
      pack: b,
      month: monthLabel(month),
      scope: scope === "group" ? "All divisions" : scopes.find((s) => s.value === scope)?.label,
      division: scope,
      prepared: !!frozen,
      check,
    };
  return {
    month,
    scope,
    months,
    scopes,
    prepared: !!frozen,
    canPrepare: can(staff, "finance:journals_post") || can(staff, "finance:periods_close"),
    badges: [
      { tone: frozen ? "success" : "neutral", label: frozen ? `Prepared ${preparedText}` : "Live, not yet prepared" },
      {
        tone: b.balanced ? "success" : "danger",
        label: b.balanced ? "Trial balance agrees" : "Trial balance does not agree",
      },
    ],
    downloads: BOOKS.filter((x) => x.id !== "balance" || scope === "group").map((x) => ({
      id: x.id,
      label: x.label,
      href: `/api/admin/books?${new URLSearchParams({ month, scope, book: x.id })}`,
    })),
    check,
    sheet: {
      division: scope,
      title: "Monthly books",
      subtitle: `${monthLabel(month)} · ${frozen ? "prepared at month end" : "live, not yet prepared"}`,
      panel: [
        ["Scope", scopes.find((s) => s.value === scope)?.label],
        ["Prepared", preparedText || "Not yet (live figures)"],
        ["Status", frozen ? "Frozen" : "Live"],
        ["Trial balance", b.balanced ? "Agrees" : "Does not agree"],
      ],
      to: { label: "For", lines: ["Directors", "Accountant"] },
      boxes: [
        ["Income this month", kobo(pm.totalIncome)],
        [pm.profit >= 0 ? "Profit this month" : "Loss this month", signedKobo(pm.profit)],
      ],
      side: {
        label: "Inside",
        lines: ["Cash and bank books", "Sales, expenses, ledgers", "Profit and loss, trial balance"],
      },
      qr: {
        url: `${siteUrl()}/admin/finance/books/month?${new URLSearchParams({ month, scope })}`,
        caption: frozen
          ? "Scan to open these books. The check code must match the admin."
          : "Scan to open these books (staff sign-in)",
        code: frozen ? `Check code ${check}` : undefined,
      },
      thanks: "Monthly books pack",
      terms: "Frozen at month end. Later corrections appear as new entries, never as edits.",
    },
    blocks: booksBlocks(b, month),
  };
}
