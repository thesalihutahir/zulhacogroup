import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Job" };

/** Orders and requests share one job page now: an order link opens its job. */
export default async function OrderPage({ params }) {
  await requireStaff("orders:view");
  const { id } = await params;
  const d = await db().collection("orders").doc(id).get();
  if (!d.exists) notFound();
  redirect(`/admin/requests/${d.data().requestId}`);
}
