import { json, bad, staffGuard } from "@/lib/api";
import { loadAccount, loadTransactions } from "@/lib/money-page";
import { loadRefund, loadWhere } from "@/lib/paystack-page";
import { loadSend, loadSendSetup, loadTransfer } from "@/lib/transfers-page";

export const dynamic = "force-dynamic";

const VIEWS = {
  where: (me) => loadWhere(me),
  transactions: (me) => loadTransactions(me),
  account: (me, q) => loadAccount(me, q.get("id") || ""),
  send: (me, q) => loadSend(me, q.get("again") || ""),
  transfer: (me, q) => loadTransfer(me, q.get("id") || ""),
  "send-setup": (me) => loadSendSetup(me),
  refund: (me, q) => loadRefund(me, q.get("payment") || ""),
};

/** The money pages for the app: the same data as the website pages. */
export async function GET(req, { params }) {
  const { view } = await params,
    load = Object.hasOwn(VIEWS, view) ? VIEWS[view] : null;
  if (!load) return bad("Not found.", 404);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const d = await load(g.staff, new URL(req.url).searchParams);
  if (!d) return bad("You cannot see this.", 403);
  return d.missing ? bad("This payment cannot be refunded here.", 404) : json(d);
}
