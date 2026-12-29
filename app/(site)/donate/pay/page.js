import { naira } from "@/lib/format";
import { windowMethods } from "@/lib/core/pay-methods.js";
import { db } from "@/lib/firebase-admin";
import { paystackOn } from "@/lib/paystack";
import { getSettings } from "@/lib/settings";
import Checkout from "@/components/pay/Checkout";
import { Block } from "@/components/site/parts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Complete your donation", robots: { index: false, follow: false } };

export default async function PayDonation({ searchParams }) {
  const q = await searchParams,
    id = String(q?.id || ""),
    k = String(q?.k || "");
  const d = id ? await db().collection("donations").doc(id).get() : null;
  if (!d?.exists || d.data().key !== k || d.data().status !== "pending" || !paystackOn())
    return (
      <Block>
        <div className="mx-auto max-w-md text-center">
          <h1 className="mb-3 !text-3xl">This donation link has expired</h1>
          <p className="text-muted">Please start again from the donation page.</p>
        </div>
      </Block>
    );
  const x = d.data(),
    settings = await getSettings();
  const methods = windowMethods(settings, "donation");
  return (
    <Block>
      <div className="mx-auto max-w-xl">
        <h1 className="mb-2 !text-[clamp(1.625rem,5vw,2.375rem)]">
          {x.recurring ? "Give monthly" : "Complete your donation"}
        </h1>
        <p className="mb-7 text-muted">
          {naira(x.amount)}
          {x.recurring ? " every month" : ""} to Zulhaco Aid · {x.fund}
        </p>
        <Checkout
          payable={{ kind: "donation", id, k }}
          amountKobo={Math.round(x.amount * 100)}
          methods={methods}
          recurring={!!x.recurring}
          doneHref={`/donate/thanks?${new URLSearchParams({ id, k })}`}
          doneLabel="Continue"
        />
      </div>
    </Block>
  );
}
