import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequestByRef } from "@/lib/api";
import { getSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { jobStep } from "@/lib/core/job-flow.js";
import { clientJob } from "@/lib/core/client-view.js";

export const PICTURE = /\.(png|jpe?g|webp|gif|avif)$/i;

/** One job for its owner's pages, or null when it is not on this account. Not signed in: to the sign-in page and back. */
export const loadClientJob = cache(async (rawRef, page = "") => {
  const ref = decodeURIComponent(rawRef).toUpperCase();
  const s = await getSession();
  if (!s || s.staff === true || !s.email)
    redirect(`/account/login?next=${encodeURIComponent(`/account/jobs/${ref}${page}`)}`);
  const r = await loadRequestByRef(ref);
  if (!r || !(await customerAuth(null, r, ""))) return null;
  const by = (c) => db().collection(c).where("requestId", "==", r.id).get();
  const [qs, os, fs, is, settings] = await Promise.all([
    by("quotes"),
    by("orders"),
    by("files"),
    by("invoices"),
    getSettings(),
  ]);
  const quotes = qs.docs
    .map(snap)
    .filter((q) => ["sent", "accepted", "rejected"].includes(q.status))
    .sort((a, b) => b.version - a.version);
  const order = os.empty ? null : snap(os.docs[0]);
  const invoices = is.docs
    .map(snap)
    .filter((i) => i.status !== "void")
    .sort((a, b) => (a.createdMs || 0) - (b.createdMs || 0));
  const files = fs.docs
    .map(snap)
    .filter((f) => f.visibility === "customer" && f.status === "clean")
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const proofs = files.filter((f) => f.kind === "proof");
  const sends = (order?.history || []).filter((h) => h.to === "proof_sent").map((h) => h.at);
  // A proof can be several pictures: everything added since the one before it was sent.
  const before = sends.length > 1 ? sends[sends.length - 2] : 0;
  const newest = proofs.filter((f) => (f.createdAt || 0) > before);
  return {
    r,
    order,
    settings,
    quote: quotes[0] || null,
    job: clientJob(r, order, quotes[0], invoices),
    step: jobStep(r, order),
    invoices,
    files: files.filter((f) => f.kind !== "proof"),
    proof: proofs.length
      ? { n: proofs.length, sentAt: sends[sends.length - 1] || null, files: newest.length ? newest : proofs.slice(-1) }
      : null,
  };
});
