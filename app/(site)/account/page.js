import { db, snap } from "@/lib/firebase-admin";
import { requireCustomer } from "@/lib/session";
import { REQUEST_STATUS, ORDER_STATUS, QUOTE_STATUS } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { fmtDate } from "@/lib/format";
import { customerId } from "@/lib/customers";
import { outstandingMinor } from "@/lib/core/invoice.js";
import AccountDashboard from "@/components/AccountDashboard";
import { SignOutButton } from "@/components/AccountAuth";
import { Block } from "@/components/site/parts";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false } };
const INV = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };
const day = (ms) => (ms ? fmtDate(ms).split(",")[0] : "");

/** The customer's dashboard: everything tied to their verified email, and what needs them now. */
export default async function Account() {
  const me = await requireCustomer();
  const by = (c) => db().collection(c).where("customerEmail", "==", me.email).get();
  const [rs, os, qs, is, cd] = await Promise.all([
    by("requests"),
    by("orders"),
    by("quotes"),
    by("invoices"),
    db().collection("customers").doc(customerId(me.email)).get(),
  ]);
  const reqs = rs.docs.map(snap),
    orders = os.docs.map(snap),
    now = Date.now();
  const byReq = Object.fromEntries(reqs.map((r) => [r.id, r])),
    orderOf = Object.fromEntries(orders.map((o) => [o.requestId, o]));

  const requests = reqs
    .sort((a, b) => b.createdMs - a.createdMs)
    .map((r) => {
      const o = orderOf[r.id],
        done = o ? ["completed", "cancelled"].includes(o.status) : ["lost", "closed"].includes(r.status);
      return {
        id: r.id,
        ref: r.ref,
        division: r.division,
        divisionLabel: r.divisionLabel,
        serviceTitle: r.serviceTitle || "",
        date: day(r.createdMs),
        status: o ? ORDER_STATUS[o.status] : REQUEST_STATUS[r.status],
        tone: o ? statusTone("order", o.status) : statusTone("request", r.status),
        state: done ? "done" : "open",
      };
    });
  const quotes = qs.docs
    .map(snap)
    .filter((q) => ["sent", "accepted", "rejected", "expired"].includes(q.status))
    .sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0))
    .map((q) => {
      const open = q.status === "sent" && (!q.validUntil || q.validUntil > now);
      return {
        id: q.id,
        ref: q.ref,
        division: q.division,
        version: q.version,
        total: q.total,
        items: (q.items || []).length,
        status: open ? "Awaiting your answer" : q.status === "sent" ? "Expired" : QUOTE_STATUS[q.status] || q.status,
        tone: open ? "warning" : statusTone("quote", q.status),
        open,
        validUntil: q.validUntil ? day(q.validUntil) : "",
      };
    });
  const orderRows = orders
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((o) => ({
      id: o.id,
      ref: o.ref,
      division: o.division,
      divisionLabel: o.divisionLabel || byReq[o.requestId]?.divisionLabel || "",
      status: ORDER_STATUS[o.status] || o.status,
      tone: statusTone("order", o.status),
      total: o.total,
      paid: o.paid || 0,
      due: o.dueDate || "",
      proof: o.status === "proof_sent",
    }));
  const invoices = is.docs
    .map(snap)
    .filter((i) => i.status !== "void")
    .sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0))
    .map((i) => ({
      id: i.id,
      number: i.number,
      ref: i.ref,
      division: i.division,
      total: i.total,
      outstanding: outstandingMinor(i) / 100,
      status: INV[i.status] || i.status,
      tone: statusTone("invoice", i.status),
      date: day(i.createdMs),
      due: i.dueDate || "",
    }));
  const name = cd.exists ? cd.data().name : "";
  return (
    <Block>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="!text-[clamp(1.8rem,5vw,2.8rem)]">
            {name ? `Hello, ${name.split(" ")[0]}.` : "Your account."}
          </h1>
          <p className="text-muted">{me.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href="/request-quote" icon="plus" size="sm">
            Request a quote
          </Button>
          <Button href="/account/profile" variant="outline" size="sm" icon="user">
            Profile
          </Button>
          <SignOutButton />
        </div>
      </div>
      <AccountDashboard requests={requests} quotes={quotes} orders={orderRows} invoices={invoices} />
    </Block>
  );
}
