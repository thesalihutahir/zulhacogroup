import { z } from "zod";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { openPdf, checkStatement, PDF_WORDS } from "@/lib/core/statement-pdf.js";
import { statementLines } from "@/lib/core/records.js";

export const dynamic = "force-dynamic";

const page = z.array(z.tuple([z.number(), z.number(), z.number(), z.string().max(500)])).max(5000);
const body = z.object({ pages: z.array(page).min(1).max(200) });

/** The words of a bank statement PDF, as the phone read them, put back into payments. Nothing is saved here. */
export async function POST(req) {
  const g = await staffGuard("finance:reconcile");
  if (g.error) return g.error;
  const b = body.safeParse(await readJson(req));
  if (!b.success) return bad("This PDF could not be read. Download the statement as CSV.");
  const pdf = openPdf(b.data.pages);
  if (pdf.error) return bad(pdf.error);
  if (!checkStatement(pdf.read, pdf.headerRow, pdf.map).ok) return bad(`${PDF_WORDS.wrong} Download it as CSV.`);
  return json({ lines: statementLines(pdf.rows, pdf.headerRow, pdf.map) });
}
