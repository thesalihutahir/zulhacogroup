import { json, bad, readJson, staffGuard } from "@/lib/api";
import { getStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { bookCsv, BOOKS } from "@/lib/core/books.js";
import { monthRange } from "@/lib/core/finance-overview.js";
import { liveBooks, preparedBooks, prepareMonth, SCOPES } from "@/lib/books";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const mayRead = (staff, scope) => {
  const vis = visibleDivisions(staff, "finance:reports_view");
  return vis === null || (scope !== "group" && vis.includes(scope));
};

/** Download one book as a spreadsheet (CSV): ?month=2027-01&scope=group&book=cash (&from=2026-11 for several months) */
export async function GET(req) {
  const staff = await getStaff();
  if (!staff) return bad("Not signed in", 401);
  const u = new URL(req.url),
    month = u.searchParams.get("month") || "",
    from = u.searchParams.get("from") || month,
    scope = u.searchParams.get("scope") || "group",
    book = u.searchParams.get("book") || "";
  if (
    !MONTH.test(month) ||
    !MONTH.test(from) ||
    from > month ||
    !SCOPES.includes(scope) ||
    !BOOKS.some((b) => b.id === book)
  )
    return bad("Choose a month, a division and a book.");
  if (!mayRead(staff, scope)) return bad("You cannot see these books.", 403);
  if (monthRange(from, month).length > 24) return bad("Choose two years or less.");
  const frozen = from === month ? await preparedBooks(month, scope) : null;
  const pack = frozen?.detailKept ? frozen.pack : await liveBooks(month, scope, from);
  const name = BOOKS.find((b) => b.id === book)
    .label.replace(/\s+/g, "-")
    .toLowerCase();
  return new Response("\uFEFF" + bookCsv(pack, book), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="zulhaco-${scope}-${from === month ? month : `${from}-to-${month}`}-${name}.csv"`,
      "cache-control": "no-store",
    },
  });
}

/** Prepare (or prepare again) a month's books now, for every division and the Group. */
export async function POST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!can(g.staff, "finance:journals_post") && !can(g.staff, "finance:periods_close"))
    return bad("Only the accountant or the CFO can prepare the books.", 403);
  if (!MONTH.test(b?.month || "")) return bad("Choose a month.");
  const r = await prepareMonth(b.month, g.staff.name || g.staff.email);
  await audit(g.staff, "books.close", { label: b.month }, { balanced: r.every((x) => x.balanced) });
  return json({ ok: true, message: `Books for ${b.month} prepared.`, result: r });
}
