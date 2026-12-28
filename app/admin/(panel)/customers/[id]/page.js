import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadCustomer } from "@/lib/customers-page";
import { waLink } from "@/lib/format";
import { PaperMenu } from "@/components/docs/PaperButtons";
import PageHead from "@/components/shell/PageHead";
import CustomerJobs from "@/components/admin/customers/CustomerJobs";
import { Button } from "@/components/ui/core";
import { Money } from "@/components/ui/rows";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }) {
  const staff = await requireStaff("customers:view");
  const v = await loadCustomer(staff, decodeURIComponent((await params).id));
  if (!v) notFound();
  const { customer: c, owes } = v;
  // The newest job with a balance is the one the payment goes to; the others are in the list below.
  const due = v.jobs.filter((j) => j.owed > 0 && j.step !== "stopped");
  const enc = encodeURIComponent(c.id);
  return (
    <div>
      <PageHead
        title={c.name}
        sub={[c.organisation, c.phone, c.email !== "–" ? c.email : ""].filter(Boolean).join(", ")}
        action={
          <>
            {v.seesMoney && v.payments.length + v.jobs.filter((j) => j.owed > 0).length > 0 && (
              <PaperMenu
                href={`/api/papers/customer/${enc}`}
                icon="file"
                label="Statement"
                title={`Statement for ${c.name}`}
                className="!border-card !bg-card"
              />
            )}
            {c.phone && (
              <>
                <Button
                  href={`tel:${c.phone}`}
                  icon="phone"
                  size="sm"
                  variant="outline"
                  className="!border-card !bg-card"
                >
                  Call
                </Button>
                <Button
                  href={waLink(c.phone, `Hello ${c.name.split(" ")[0]}, this is Zulhaco.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  icon="whatsapp"
                  size="sm"
                  variant="outline"
                  className="!border-card !bg-card"
                >
                  WhatsApp
                </Button>
              </>
            )}
          </>
        }
      />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-start lg:gap-5">
        <section className="mb-3 rounded-[28px] bg-band p-5 text-on-band">
          {v.seesMoney && (
            <>
              <p className="text-[13px] text-on-band/75">{owes > 0 ? "Owes us" : "Owes nothing"}</p>
              <p className="mt-1.5">
                <Money value={owes} />
              </p>
            </>
          )}
          <div className={`flex gap-2.5 ${v.seesMoney ? "mt-[18px]" : ""}`}>
            {v.canPay && due.length > 0 && (
              <Button
                href={
                  due.length === 1
                    ? `/admin/jobs/${due[0].id}?pay=1`
                    : `/admin/jobs?owes=1&q=${encodeURIComponent(c.phone || c.name)}`
                }
                icon="wallet"
                className="min-w-0 flex-1 !border-white !bg-white !px-3 text-sm !text-deep dark:!border-primary dark:!bg-primary dark:!text-on-primary"
              >
                Take payment
              </Button>
            )}
            {v.canAdd && (
              <Button
                href={`/admin/jobs/new?customer=${enc}`}
                icon="plus"
                className="min-w-0 flex-1 !border-transparent !bg-white/15 !px-3 text-sm !text-on-band hover:!bg-white/25"
              >
                New job
              </Button>
            )}
          </div>
        </section>
        <CustomerJobs jobs={v.jobs} payments={v.payments} files={v.files} seesMoney={v.seesMoney} />
      </div>
    </div>
  );
}
