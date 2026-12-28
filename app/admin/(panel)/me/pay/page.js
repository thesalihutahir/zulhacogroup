import { redirect } from "next/navigation";

/** Payslips are part of My Profile (28 Dec 2026); older links and notifications still lead there. */
export default function MyPayPage() {
  redirect("/admin/me#pay");
}
