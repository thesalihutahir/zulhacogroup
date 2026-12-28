import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequest, siteUrl } from "@/lib/api";
import { getCustomer } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { banksFor } from "@/lib/doc-parts";
import { paystackOn } from "@/lib/paystack";
import { savedCards } from "@/lib/payments";
import { WorldMark } from "@/components/theme/WorldSync";
import Checkout from "@/components/pay/Checkout";
import { Block } from "@/components/site/parts";
import { Button, Icon } from "@/components/ui/core";
import PhoneQr from "@/components/site/PhoneQr";
import PayChoice from "@/components/pay/PayChoice";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pay invoice", robots: { index: false, follow: false } };
const naira = (kobo) => "₦" + (kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });

export default async function PayInvoice({ params, searchParams }) {
  const number = decodeURIComponent((await params).number),
    k = (await searchParams)?.k || "";
  const s = await db().collection("invoices").where("number", "==", number).limit(1).get();
  const inv = s.empty ? null : snap(s.docs[0]),
    r = inv ? await loadRequest(inv.requestId) : null;
  const back = `/invoice/${encodeURIComponent(number)}${k ? `?k=${encodeURIComponent(k)}` : ""}`;
  if (!inv || !r || !(await customerAuth(null, r, k)))
    return (
      <Block>
        <div className="mx-auto max-w-md text-center">
          <h1 className="mb-3 !text-3xl">We couldn’t open that invoice</h1>
          <p className="text-muted">The link may be incomplete or out of date.</p>
        </div>
      </Block>
    );
  const order =
    inv.orderId && inv.kind === "deposit" ? (await db().collection("orders").doc(inv.orderId).get()).data() : null;
  const canChoose =
    !!order && inv.status === "issued" && !(inv.paid > 0) && !(inv.credited > 0) && Number(order.total) > inv.total;
  const out = outstandingMinor(inv),
    settings = await getSettings();
  const methods = { transfer: true, ussd: true, card: true, ...(settings.payments?.methods || {}) };
  const sess = await getCustomer(),
    email = (inv.customerEmail || r.customerEmail || "").toLowerCase();
  const signedIn = !!(sess && sess.staff !== true && sess.email?.toLowerCase() === email);
  const cards = signedIn ? (await savedCards(email)).map(({ code, ...c }) => c) : [];
  return (
    <Block>
      <WorldMark world={inv.division} />
      <div className="mx-auto grid max-w-4xl gap-8 lg:grid-cols-[1fr_320px] lg:gap-12">
        <div>
          <a
            href={back}
            className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted no-underline hover:text-fg"
          >
            <Icon name="left" size={14} />
            Invoice {inv.number}
          </a>
          <h1 className="mb-6 !text-[clamp(1.625rem,5vw,2.375rem)]">Pay {naira(out)}</h1>
          {!["issued", "part_paid"].includes(inv.status) || out <= 0 ? (
            <div>
              <p className="mb-5 text-muted">This invoice has nothing left to pay. Thank you.</p>
              <Button href={back}>View invoice</Button>
            </div>
          ) : !paystackOn() ? (
            <p className="text-muted">
              Online payment is not switched on yet. Please use the bank details on your invoice.
            </p>
          ) : (
            <>
              {canChoose && (
                <PayChoice
                  number={inv.number}
                  jobRef={r.ref}
                  k={k}
                  deposit={naira(out)}
                  full={naira(Math.round(Number(order.total) * 100))}
                  depositLabel={inv.items?.[0]?.description?.replace(/ for .*/, "") || "Deposit"}
                />
              )}
              <Checkout
                payable={{ kind: "invoice", number: inv.number, k }}
                amountKobo={out}
                methods={methods}
                cards={cards}
                canSaveCard={signedIn}
                manualBanks={banksFor(settings, inv.division)}
                doneHref={back}
                doneLabel="Back to invoice"
              />
            </>
          )}
        </div>
        <aside className="h-fit rounded-2xl bg-panel/60 p-5 text-sm lg:sticky lg:top-24">
          <h2 className="mb-3 !text-base">Summary</h2>
          <dl className="space-y-2">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Invoice</dt>
              <dd className="font-medium">{inv.number}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Order</dt>
              <dd>{inv.ref}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">From</dt>
              <dd>{inv.divisionLabel || "Zulhaco Group"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Invoice total</dt>
              <dd className="num">₦{Number(inv.total).toLocaleString("en-NG")}</dd>
            </div>
            {inv.paid > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Already paid</dt>
                <dd className="num">₦{Number(inv.paid).toLocaleString("en-NG")}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-line pt-2 text-base font-semibold">
              <dt>To pay now</dt>
              <dd className="num">{naira(out)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-muted">
            Zulhaco Horizon Ltd · RC 7960361. Your receipt comes from Paystack; the invoice updates as soon as the
            payment is confirmed.
          </p>
          <PhoneQr
            className="mt-4 !bg-card"
            url={`${siteUrl()}/invoice/${encodeURIComponent(inv.number)}/pay${k ? `?k=${encodeURIComponent(k)}` : ""}`}
            note="Scan to pay from your phone or bank app."
          />
        </aside>
      </div>
    </Block>
  );
}
