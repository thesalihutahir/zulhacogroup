import { db, snap } from "@/lib/firebase-admin";
import { json, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { listRequests, listOrders, listStaff } from "@/lib/queries";
import { memo } from "@/lib/memo";

const has = (hay, q) => hay.filter(Boolean).join(" ").toLowerCase().includes(q);
// Search across the things this person is allowed to see. Small data sets are filtered in memory.
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    q = (new URL(req.url).searchParams.get("q") || "").trim().toLowerCase();
  if (q.length < 2) return json({ results: [] });
  const out = [],
    safe = (p) => p.catch(() => []),
    keep = (k, fn) => memo(`search:${me.uid}:${k}`, 60000, async () => (await safe(fn())) || []);
  const [reqs, ords, invs, custs, people, tasks] = await Promise.all([
    can(me, "requests:view") ? keep("req", () => listRequests(me, 150)) : [],
    can(me, "orders:view") ? keep("ord", () => listOrders(me, 150)) : [],
    can(me, "invoices:view")
      ? keep("inv", () =>
          db()
            .collection("invoices")
            .orderBy("createdAt", "desc")
            .limit(150)
            .get()
            .then((s) => s.docs.map(snap))
        )
      : [],
    can(me, "customers:view")
      ? keep("cus", () =>
          db()
            .collection("customers")
            .limit(250)
            .get()
            .then((s) => s.docs.map(snap))
        )
      : [],
    can(me, "hr:staff_view") ? keep("ppl", () => listStaff()) : [],
    safe(
      db()
        .collection("tasks")
        .where("assignedTo", "==", me.uid)
        .limit(100)
        .get()
        .then((s) => s.docs.map(snap))
    ),
  ]);
  reqs
    .filter((r) =>
      has([r.ref, r.contact?.name, r.contact?.phone, r.customerEmail, r.contact?.organisation, r.serviceTitle], q)
    )
    .slice(0, 6)
    .forEach((r) =>
      out.push({
        type: "Job",
        title: r.contact?.name || r.ref,
        subtitle: `${r.ref}, ${r.summary || r.serviceTitle || r.divisionLabel}`,
        href: `/admin/jobs/${r.id}`,
      })
    );
  // A job is found once: orders only add the ones whose request this person can't see (production staff).
  ords
    .filter((o) => !reqs.some((r) => r.id === o.requestId) && has([o.ref, o.customer?.name, o.customer?.phone], q))
    .slice(0, 5)
    .forEach((o) =>
      out.push({
        type: "Job",
        title: o.customer?.name || o.ref,
        subtitle: `${o.ref}, ${o.summary || o.divisionLabel}`,
        href: `/admin/jobs/${o.requestId || o.id}`,
      })
    );
  invs
    .filter((i) => has([i.number, i.ref, i.customer?.name], q))
    .slice(0, 5)
    .forEach((i) =>
      out.push({
        type: "Invoice",
        title: i.number,
        subtitle: `${i.customer?.name || ""} · ${i.ref}`,
        href: `/admin/finance/invoices/${i.id}`,
      })
    );
  custs
    .filter((c) => has([c.name, c.email, c.phone, c.organisation], q))
    .slice(0, 5)
    .forEach((c) =>
      out.push({
        type: "Customer",
        title: c.name || c.email,
        subtitle: [c.email, c.phone].filter(Boolean).join(" · "),
        href: "/admin/customers",
      })
    );
  people
    .filter((p) => has([p.name, p.email, p.title], q))
    .slice(0, 5)
    .forEach((p) =>
      out.push({ type: "Person", title: p.name || p.email, subtitle: p.title || p.email, href: "/admin/people" })
    );
  tasks
    .filter((t) => has([t.title], q))
    .slice(0, 4)
    .forEach((t) =>
      out.push({
        type: "Task",
        title: t.title,
        subtitle: t.dueDate ? `Due ${t.dueDate}` : "My task",
        href: "/admin/tasks",
      })
    );
  return json({ results: out });
}
