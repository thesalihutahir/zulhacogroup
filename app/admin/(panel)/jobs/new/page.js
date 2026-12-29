import { requireStaff } from "@/lib/session";
import { loadNewJob } from "@/lib/jobs-page";
import PageHead from "@/components/shell/PageHead";
import NewJob from "@/components/admin/jobs/NewJob";

export const dynamic = "force-dynamic";
export const metadata = { title: "New job" };

/** The front desk sale: customer, item, price, then the quote or the payment. */
export default async function NewJobPage({ searchParams }) {
  const staff = await requireStaff("requests:create");
  const q = (await searchParams) || {};
  const known = q.email ? { name: String(q.name || "").slice(0, 120), email: String(q.email).slice(0, 200) } : null;
  const { divisions, ...data } = await loadNewJob(
    staff,
    String(q.lead || ""),
    String(q.customer || "").slice(0, 200),
    known
  );
  // Prints first; ?division= (from a division's page) wins.
  const first = divisions.find((d) => d.slug === q.division);
  // "Start a job with this" on Prices: the item, how many, its size and extras.
  const listed = data.priceList.find((x) => x.id === q.item && x.division === first?.slug),
    [, w = "", h = ""] = /^([\d.]{1,6})x([\d.]{1,6})$/.exec(String(q.size || "")) || [];
  const item = listed && {
    id: listed.id,
    qty: Math.max(1, parseInt(q.qty, 10) || 1),
    size: { w, h },
    options: String(q.extras || "")
      .split(".")
      .filter((x) => x && listed.options[x])
      .map(Number),
  };
  return (
    <div>
      <PageHead title="New job" />
      <NewJob
        divisions={first ? [first, ...divisions.filter((d) => d !== first)] : divisions}
        {...data}
        item={item || null}
      />
    </div>
  );
}
