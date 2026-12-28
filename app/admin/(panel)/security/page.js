import { redirect } from "next/navigation";

/** The password and second step are part of My Profile (28 Dec 2026). */
export default function Security() {
  redirect("/admin/me#security");
}
