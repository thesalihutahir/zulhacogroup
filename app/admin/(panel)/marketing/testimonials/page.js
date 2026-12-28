import { redirect } from "next/navigation";

/** Feedback moved under Customers on 28 Dec 2026; old links still work. */
export default function Moved() {
  redirect("/admin/customers/feedback");
}
