import { bad, staffGuard } from "@/lib/api";
import { transactionsCsv } from "@/lib/money-page";

export const dynamic = "force-dynamic";

// A name typed by a customer must never run as a formula when the file is opened in a spreadsheet.
const cell = (v) => {
  const s = String(v ?? ""),
    safe = typeof v !== "number" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Transactions as a spreadsheet, with the same search and filter as the page: ?kind=in&q=amina */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const p = new URL(req.url).searchParams;
  const rows = await transactionsCsv(g.staff, { kind: p.get("kind") || "", q: (p.get("q") || "").slice(0, 80) });
  if (!rows) return bad("You cannot see transactions.", 403);
  return new Response("\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\n") + "\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="zulhaco-transactions.csv"',
      "cache-control": "no-store",
    },
  });
}
