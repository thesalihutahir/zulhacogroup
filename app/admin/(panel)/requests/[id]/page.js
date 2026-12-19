import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { can as coreCan, normalizeStaff } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { listStaff } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { loadRequest } from "@/lib/api";
import { FORM_FIELDS } from "@/lib/forms";
import { REQUEST_STATUS, ARTWORK_STATUS } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { RequestActions, QuoteEditor, StaffUpload } from "@/components/admin/forms";
import { Badge, Button, Icon } from "@/components/ui/core";
import { statusTone } from "@/lib/status";

export const metadata = { title: "Request" };
export default async function RequestPage({ params }) {
  const staff = await requireStaff("requests:view");
  const { id } = await params;
  const r = await loadRequest(id);
  if (!r || !can(staff, "requests:view", r.division)) notFound();
  const settings = await getSettings();
  const [qs, os, ms, fs, team, pl] = await Promise.all([
    db().collection("quotes").where("requestId", "==", id).get(),
    db().collection("orders").where("requestId", "==", id).limit(1).get(),
    db().collection("requests").doc(id).collection("messages").get(),
    db().collection("files").where("requestId", "==", id).get(),
    listStaff(),
    can(staff, "quotes:create", r.division)
      ? db().collection("priceItems").where("division", "==", r.division).limit(500).get()
      : Promise.resolve({ docs: [] }),
  ]);
  const priceList = pl.docs
    .map(snap)
    .filter((x) => x.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ createdAt, updatedAt, ...x }) => x);
  const quotes = qs.docs.map(snap).sort((a, b) => b.version - a.version);
  const order = os.empty ? null : snap(os.docs[0]);
  const messages = ms.docs.map(snap).sort((a, b) => a.at - b.at);
  const files = fs.docs.map(snap).sort((a, b) => a.createdAt - b.createdAt);
  const fields = FORM_FIELDS[r.division] || [];
  const label = (k) => fields.find((f) => f.key === k)?.label || k;
  const canWrite = can(staff, "requests:edit", r.division);
  const fileTone = { clean: "success", pending: "warning", infected: "danger", rejected: "danger" };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/requests" className="text-sm underline">
            ← Requests
          </Link>
          <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">{r.ref}</h1>
          <p className="text-slate">
            {r.divisionLabel}
            {r.serviceTitle ? ` · ${r.serviceTitle}` : ""} · {fmtDate(r.createdMs)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={statusTone("request", r.status)} dot>
            {REQUEST_STATUS[r.status]}
          </Badge>
          {order && (
            <Button href={`/admin/orders/${order.id}`} size="sm" variant="outline">
              Open order
            </Button>
          )}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <div className="rounded-card bg-card p-5 shadow-sm">
            <h3 className="mb-2">Customer</h3>
            <p>
              {r.contact.name}
              {r.contact.organisation ? ` · ${r.contact.organisation}` : ""}
            </p>
            <p>
              <a href={`tel:${r.contact.phone}`}>{r.contact.phone}</a> ·{" "}
              <a href={`mailto:${r.contact.email}`}>{r.contact.email}</a>
            </p>
            {r.city && <p className="text-slate">{r.city}</p>}
          </div>
          <div className="rounded-card bg-card p-5 shadow-sm">
            <h3 className="mb-2">Request details</h3>
            <dl className="grid gap-2 text-sm">
              {Object.entries(r.answers || {})
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-slate">{label(k)}</dt>
                    <dd className="whitespace-pre-wrap">{v}</dd>
                  </div>
                ))}
              {r.artworkStatus && (
                <div>
                  <dt className="text-slate">Artwork</dt>
                  <dd>{ARTWORK_STATUS[r.artworkStatus]}</dd>
                </div>
              )}
              {r.deadline && (
                <div>
                  <dt className="text-slate">Needed by</dt>
                  <dd>{r.deadline}</dd>
                </div>
              )}
              {r.delivery && (
                <div>
                  <dt className="text-slate">Delivery</dt>
                  <dd>{r.delivery}</dd>
                </div>
              )}
            </dl>
          </div>
          <div className="rounded-card bg-card p-5 shadow-sm">
            <h3 className="mb-2">Files</h3>
            {files.length ? (
              <ul className="space-y-2 text-sm">
                {files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {f.status === "clean" ? (
                        <a className="underline" href={`/api/files/${f.id}`}>
                          {f.name}
                        </a>
                      ) : (
                        f.name
                      )}
                      <span className="text-slate">
                        {" "}
                        · {f.source}
                        {f.visibility === "customer" ? " · shared" : ""}
                      </span>
                    </span>
                    <Badge tone={fileTone[f.status]}>{f.status}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate">No files.</p>
            )}
            {files.some((f) => f.status === "pending") && (
              <p className="mt-2 text-sm text-slate">Pending files are still being scanned and cannot be opened yet.</p>
            )}
            {canWrite && (
              <div className="mt-4 border-t border-ink/10 pt-4">
                <p className="mb-1 text-sm text-muted">Attach a file (proof, deliverable…)</p>
                <StaffUpload requestId={id} />
              </div>
            )}
          </div>
        </div>
        <div className="space-y-6">
          {canWrite && (
            <RequestActions
              id={id}
              status={r.status}
              assignedTo={r.assignedTo}
              staffList={team
                .filter(
                  (t) =>
                    t.active !== false &&
                    (t.uid === r.assignedTo ||
                      coreCan(normalizeStaff(t.uid, t, protectedUid()), "requests:edit", r.division, staff.map))
                )
                .map((t) => ({ uid: t.uid, name: t.name || t.email }))}
            />
          )}
          {(can(staff, "quotes:create", r.division) ||
            can(staff, "quotes:approve", r.division) ||
            can(staff, "quotes:approve_executive")) && (
            <QuoteEditor
              requestId={id}
              quotes={quotes}
              hasOrder={!!order}
              tierLimit={Number(settings.quoteTier1Limit)}
              canCreate={can(staff, "quotes:create", r.division)}
              priceList={priceList}
              pricingRules={settings.pricingRules || {}}
            />
          )}
          <div className="rounded-card bg-card p-5 shadow-sm">
            <h3 className="mb-2">Conversation and notes</h3>
            {messages.length ? (
              <ul className="space-y-3 text-sm">
                {messages.map((m) => (
                  <li key={m.id} className={m.visibility === "internal" ? "rounded-lg bg-cta/20 p-2" : ""}>
                    <span className="text-xs text-slate">
                      {m.authorName} · {fmtDate(m.at)} ·{" "}
                      {m.visibility === "internal"
                        ? "internal note"
                        : m.from === "customer"
                          ? "customer"
                          : "sent to customer"}
                    </span>
                    <br />
                    <span className="whitespace-pre-wrap">{m.body}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate">Nothing yet.</p>
            )}
          </div>
          <div className="rounded-card bg-card p-5 shadow-sm">
            <h3 className="mb-2">History</h3>
            <ul className="space-y-1 text-sm">
              {[...(r.history || [])].reverse().map((h, i) => (
                <li key={i}>
                  <span className="text-slate">
                    {fmtDate(h.at)} · {h.by}
                  </span>{" "}
                  {h.to ? `Moved to ${REQUEST_STATUS[h.to] || h.to}.` : ""} {h.note}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
