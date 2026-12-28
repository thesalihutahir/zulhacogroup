import { bad, limited } from "@/lib/api";
import { loadPaper } from "@/lib/papers/load";
import { renderPaper } from "@/lib/papers/layout.js";

export const dynamic = "force-dynamic";

/** Every paper as a PDF, the same file for the website and the Android app. ?save=1 downloads it, otherwise it opens. */
export async function GET(req, { params }) {
  if (await limited(req, "papers", 60, 60000, { shared: false }))
    return bad("Too many papers at once. Wait a minute.", 429);
  const { kind, id } = await params,
    q = Object.fromEntries(new URL(req.url).searchParams);
  const paper = await loadPaper(kind, decodeURIComponent(id), q);
  if (paper.error) return bad(paper.error, paper.status);
  return new Response(renderPaper(paper), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `${q.save ? "attachment" : "inline"}; filename="${paper.file}"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
