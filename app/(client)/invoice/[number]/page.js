import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequest, trackKeyFor, siteUrl } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { fromMinor } from "@/lib/core/ledger.js";
import { invoiceDoc, receiptDoc, creditDoc } from "@/lib/doc-parts";
import { verifyUrl, collectText } from "@/lib/verify";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PaperButtons from "@/components/docs/PaperButtons";
import { Button } from "@/components/ui/core";
import PageHead from "@/components/shell/PageHead";
import { NotYours, Screen } from "@/components/client/parts";
import { accountHolder } from "@/lib/account-data";
import { naira } from "@/lib/format";
import { privateMeta } from "@/lib/seo";

export const metadata = privateMeta("invoice", "Invoice");
const LABEL = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };

export default async function InvoicePage({ params, searchParams }) {
  const number = decodeURIComponent((await params).number),
    q = await searchParams,
    k = q?.k || "";
  const s = await db().collection("invoices").where("number", "==", number).limit(1).get();
  const inv = s.empty ? null : snap(s.docs[0]),
    r = inv ? await loadRequest(inv.requestId) : null;
  if (!inv || !r || !(await customerAuth(null, r, k)))
    return <NotYours what="invoice" href="/account/payments" label="My payments" />;
  const settings = await getSettings(),
    out = fromMinor(outstandingMinor(inv));
  const showReceipt = q?.view === "receipt" && inv.paid > 0;
  const payments = showReceipt
    ? (await db().collection("payments").where("invoiceId", "==", inv.id).get()).docs
        .map(snap)
        .sort((x, y) => (x.at || 0) - (y.at || 0))
    : [];
  const cns = (await db().collection("creditNotes").where("invoiceId", "==", inv.id).get()).docs.map(snap);
  const cn = q?.view === "credit" ? cns.find((c) => c.id === q.cn) : null;
  const payUrl = `${siteUrl()}/invoice/${encodeURIComponent(inv.number)}/pay?k=${trackKeyFor(r)}`;
  const here = (v, id) =>
    `/invoice/${encodeURIComponent(inv.number)}?${new URLSearchParams({ ...(k ? { k } : {}), ...(v ? { view: v } : {}), ...(id ? { cn: id } : {}) })}`;
  const sub = `${inv.number}, ${out > 0 && inv.status !== "void" ? `${naira(out)} left to pay` : (LABEL[inv.status] || "").toLowerCase()}`;
  const me = await accountHolder(),
    back = me && me.email === r.customerEmail ? `/account/jobs/${encodeURIComponent(r.ref)}/papers` : false;
  return (
    <Screen world={inv.division} wide>
      <PageHead title={showReceipt ? "Receipt" : cn ? "Credit note" : "Invoice"} sub={sub} back={back} />
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        {["issued", "part_paid"].includes(inv.status) && out > 0 && (
          <Button
            href={`/invoice/${encodeURIComponent(inv.number)}/pay${k ? `?k=${encodeURIComponent(k)}` : ""}`}
            icon="lock"
          >
            Pay {naira(out)}
          </Button>
        )}
        {(showReceipt || cn) && (
          <Button href={here("")} variant="outline" size="sm" icon="file">
            Show the invoice
          </Button>
        )}
        {inv.paid > 0 && !showReceipt && (
          <Button href={here("receipt")} variant="outline" size="sm" icon="receipt">
            Show the receipt
          </Button>
        )}
        {cns
          .filter((c) => c.id !== cn?.id)
          .map((c) => (
            <Button key={c.id} href={here("credit", c.id)} variant="outline" size="sm" icon="receipt">
              Credit note {c.number}
            </Button>
          ))}
        <PaperButtons
          href={`/api/papers/invoice/${encodeURIComponent(inv.number)}?${new URLSearchParams({
            ...(k ? { k } : {}),
            ...(cn ? { view: "credit", cn: cn.id } : showReceipt ? { view: "receipt" } : {}),
          })}`}
        />
      </div>
      {cn ? (
        <DocumentLayout {...creditDoc(cn, inv, settings, { url: verifyUrl("c", cn.number) })} />
      ) : showReceipt ? (
        <DocumentLayout
          {...receiptDoc(inv, payments, settings, out, {
            url: verifyUrl("r", inv.number),
            collect: collectText(inv.ref),
          })}
        />
      ) : (
        <DocumentLayout {...invoiceDoc(inv, settings, { outstanding: out, payUrl })} />
      )}
    </Screen>
  );
}
