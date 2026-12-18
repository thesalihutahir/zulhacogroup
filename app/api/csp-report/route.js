import { NextResponse } from "next/server";
import { limited } from "@/lib/api";

// Receives Content-Security-Policy-Report-Only reports from browsers and writes a short line to the logs.
// Nothing is stored. Look for "csp-violation" in the Vercel logs before switching the policy to enforce.
export async function POST(req) {
  if (await limited(req, "csp", 30, 60000, { shared: false })) return new NextResponse(null, { status: 204 });
  try {
    const text = (await req.text()).slice(0, 8000);
    const r = JSON.parse(text)?.["csp-report"] || {};
    console.warn(
      "csp-violation",
      JSON.stringify({
        page: String(r["document-uri"] || "").split("?")[0],
        directive: r["effective-directive"] || r["violated-directive"],
        blocked: String(r["blocked-uri"] || "").split("?")[0],
      })
    );
  } catch {}
  return new NextResponse(null, { status: 204 });
}
