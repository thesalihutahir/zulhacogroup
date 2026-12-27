import { redirect } from "next/navigation";

/** Requests and Orders are one Jobs list now. */
export default function OldRequests() {
  redirect("/admin/jobs");
}
