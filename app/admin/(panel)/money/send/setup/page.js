import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadSendSetup } from "@/lib/transfers-page";
import PageHead from "@/components/shell/PageHead";
import { Badge } from "@/components/ui/core";
import CopyLine from "@/components/admin/money/CopyLine";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up sending money" };

const Step = ({ n, title, children }) => (
  <li className="flex gap-4 py-5 first:pt-0 last:pb-0">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint font-semibold tabular-nums">
      {n}
    </span>
    <div className="min-w-0 flex-1 space-y-2">
      <h2 className="!text-base font-semibold">{title}</h2>
      {children}
    </div>
  </li>
);

/** What to do once on Paystack and Cloudflare so that this site may send money. Never shows a key. */
export default async function Setup() {
  const d = loadSendSetup(await requireStaff());
  if (!d) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title="Set up sending money" sub="Done once, on Paystack and Cloudflare" back="/admin/money/send" />
      <div className="max-w-2xl">
        <p className="mb-3 flex flex-wrap gap-2">
          <Badge tone={d.ready ? "success" : "warning"} dot>
            {d.ready ? "The sending key is added" : "The sending key is missing"}
          </Badge>
          {d.mode && (
            <Badge tone={d.mode === "live" ? "success" : "warning"} dot>
              {d.mode === "live" ? "Real money" : "Test mode: no real money moves"}
            </Badge>
          )}
        </p>
        <ol className="divide-y divide-line rounded-card bg-card p-[18px] shadow-sm">
          <Step n={1} title="Let the website approve each transfer">
            <p>
              On Paystack open Settings, then Preferences. Turn off “Confirm transfers before sending”, so Paystack does
              not ask for a code each time. If you see “Transfer approval”, turn it on and paste this address. Paystack
              then checks with us before any money leaves.
            </p>
            <CopyLine text={d.approvalUrl} label="Copy the address" />
          </Step>
          <Step n={2} title="Make a separate key for sending">
            <p>
              On Paystack open Settings, then API keys. Make a restricted key named “Website transfers” that may write
              Transfers and read Balance. Keep it away from chats and emails.
            </p>
          </Step>
          <Step n={3} title="Give the key to Cloudflare">
            <p>
              On Cloudflare open Workers, then zulhacogroup, Settings, Variables and Secrets. Add a Secret with this
              name and paste the key as its value.
            </p>
            <CopyLine text="PAYSTACK_TRANSFER_KEY" label="Copy the name" />
          </Step>
          <Step n={4} title="Send a small amount first">
            <p>Send ₦100 to your own account and watch it reach Received before you send anything larger.</p>
          </Step>
        </ol>
      </div>
    </div>
  );
}
