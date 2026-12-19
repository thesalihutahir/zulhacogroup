import { db, snap, bucket } from "@/lib/firebase-admin";
import { getStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { customerAuth, loadRequest, bad } from "@/lib/api";
import { safeName } from "@/lib/format";
import { mayUseRegister, REGISTERS } from "@/lib/core/registers.js";
import { RECORD_SCOPES } from "@/lib/core/capabilities.js";

// Download a file, streamed through the server (no public links). Only files that passed scanning are served.
export async function GET(req, { params }) {
  const { id } = await params;
  const d = await db().collection("files").doc(id).get();
  const f = d.exists ? snap(d) : null;
  if (!f || f.status !== "clean") return bad("File not available", 404);
  const staff = await getStaff();
  let ok = false;
  if (f.kind === "application") ok = !!staff && can(staff, "hr:recruitment");
  else if (f.kind === "record")
    ok =
      !!staff &&
      (REGISTERS[f.scope]
        ? mayUseRegister(staff, f.scope, can)
        : !!RECORD_SCOPES[f.scope] && RECORD_SCOPES[f.scope].some((c) => can(staff, c)));
  else if (f.kind === "document")
    ok = !!staff && (can(staff, "governance:filings") || can(staff, "governance:resolutions"));
  else {
    const r = await loadRequest(f.requestId);
    if (!r) return bad("Not found", 404);
    ok = !!staff && can(staff, "requests:view", r.division);
    if (!ok && f.visibility === "customer") ok = await customerAuth(req, r, new URL(req.url).searchParams.get("k"));
  }
  if (!ok) return bad("Not authorised", 403);
  const res = await bucket().file(f.path).stream();
  if (!res.ok) return bad("File unavailable", 404);
  return new Response(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeName(f.name)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
