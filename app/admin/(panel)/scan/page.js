import { requireStaff } from "@/lib/session";
import Scanner from "@/components/admin/Scanner";

export const metadata = { title: "Scan a code" };

/** Scan a client's collection code, a job label, or a receipt / payslip check code. */
export default async function ScanPage() {
  await requireStaff();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Scan a code
        </h1>
        <p className="text-sm text-muted">
          Point the camera at a collection code, a job label, or the code on a receipt or payslip.
        </p>
      </div>
      <Scanner />
    </div>
  );
}
