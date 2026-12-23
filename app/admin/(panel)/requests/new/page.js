import { requireStaff } from "@/lib/session";
import NewRequestForm from "@/components/admin/NewRequestForm";
import { loadNewRequest } from "@/lib/new-request-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "New request" };
export default async function NewRequest({ searchParams }) {
  const staff = await requireStaff("requests:create");
  const { divisions: allowed, services, lead } = await loadNewRequest(staff, String((await searchParams)?.lead || ""));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          New request
        </h1>
        <p className="text-muted">
          Record a customer who walked in, phoned or messaged. They can be sent a quote like any other request.
        </p>
      </div>
      <NewRequestForm divisions={allowed} services={services} lead={lead} />
    </div>
  );
}
