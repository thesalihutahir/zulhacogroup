import { redirect } from "next/navigation";

/** Tracking moved into the client account: jobs are followed at /account/jobs. */
export default function Track() {
  redirect("/account/jobs");
}
