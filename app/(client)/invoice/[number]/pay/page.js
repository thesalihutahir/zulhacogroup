import { db, snap } from "@/lib/firebase-admin";
import { customerAuth, loadRequest } from "@/lib/api";
import { getCustomer } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { jobRow } from "@/lib/core/jobs-list.js";
import { banksFor } from "@/lib/doc-parts";
import { ownAccountOn, windowMethods } from "@/lib/core/pay-methods.js";
import { paystackOn } from "@/lib/paystack";
import { savedCards } from "@/lib/payments";
import PageHead from "@/components/shell/PageHead";
import Checkout from "@/components/pay/Checkout";
import PayChoice from "@/components/pay/PayChoice";
import { NotYours, Screen } from "@/components/client/parts";
import { Button, EmptyState } from "@/components/ui/core";
import { Money } from "@/components/ui/rows";
import { privateMeta } from "@/lib/seo";

export const metadata = privateMeta("pay", "Pay");
const naira = (kobo) => "₦" + (kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const TITLE = { deposit: "Pay to start", balance: "Pay the balance", full: "Pay for your job" };

/** Paying one invoice (approved 27 Dec 2026): what is left, how to pay it, one button. */
export default async function PayInvoice({ params, searchParams }) {
  const number = decodeURIComponent((await params).number),
    k = (await searchParams)?.k || "";
  const s = await db().collection("invoices").where("number", "==", number).limit(1).get();
  const inv = s.empty ? null : snap(s.docs[0]),
    r = inv ? await loadRequest(inv.requestId) : null;
  if (!inv || !r || !(await customerAuth(null, r, k)))
    return <NotYours what="invoice" href="/account/payments" label="My payments" />;
  const order = inv.orderId ? snap(await db().collection("orders").doc(inv.orderId).get()) : null;
  const canChoose =
    inv.kind === "deposit" &&
    !!order &&
    inv.status === "issued" &&
    !(inv.paid > 0) &&
    !(inv.credited > 0) &&
    Number(order.total) > inv.total;
  const out = outstandingMinor(inv),
    settings = await getSettings();
  const methods = windowMethods(settings),
    account = paystackOn() && ownAccountOn(settings);
  const sess = await getCustomer(),
    email = (inv.customerEmail || r.customerEmail || "").toLowerCase();
  const signedIn = sess?.email?.toLowerCase() === email;
  const cards = signedIn ? (await savedCards(email)).map(({ code, ...c }) => c) : [];
  // A signed-in customer goes back to the job. A visitor with the payment link goes back to the invoice.
  const back = signedIn
    ? `/account/jobs/${encodeURIComponent(r.ref)}`
    : `/invoice/${encodeURIComponent(number)}${k ? `?k=${encodeURIComponent(k)}` : ""}`;
  // The rest of a job that is already partly paid is a balance, whatever the first bill was called.
  const rest = inv.kind === "balance" || inv.paid > 0;
  const banks = banksFor(settings, inv.division),
    open = ["issued", "part_paid"].includes(inv.status) && out > 0;
  return (
    <Screen world={inv.division}>
      <PageHead
        title={rest ? TITLE.balance : TITLE[inv.kind] || "Pay"}
        sub={jobRow(r, order).what || inv.ref}
        back={back}
      />
      {!open ? (
        <EmptyState icon="success" title="Nothing left to pay" action={<Button href={back}>Back to the job</Button>}>
          This invoice is settled. Thank you.
        </EmptyState>
      ) : (
        <>
          <section className="mb-3 rounded-[28px] bg-band p-[22px] text-on-band shadow-nav lg:p-7">
            <p className="text-[13px] text-on-band/75">
              {inv.kind === "deposit" && !rest ? "To pay now" : "Left to pay"}
            </p>
            <Money value={out / 100} className="mt-1 block text-[40px]" />
          </section>
          {canChoose && (
            <PayChoice
              number={inv.number}
              jobRef={r.ref}
              k={k}
              deposit={naira(out)}
              full={naira(Math.round(Number(order.total) * 100))}
            />
          )}
          <Checkout
            payable={{ kind: "invoice", number: inv.number, k }}
            amountKobo={out}
            methods={paystackOn() ? methods : { card: false, transfer: false, ussd: false }}
            account={account}
            cards={paystackOn() ? cards : []}
            manualBanks={banks}
            reference={inv.number}
            note={
              !paystackOn()
                ? "Online payment is not switched on yet. Please pay into our bank account."
                : rest
                  ? "You can also pay when you collect."
                  : null
            }
            doneHref={back}
            doneLabel={signedIn ? "Back to my job" : "Back to the invoice"}
          />
        </>
      )}
    </Screen>
  );
}
