import { db, snap } from "@/lib/firebase-admin";
import { fmtDate } from "@/lib/format";

/** Customers, most recent request first, ready to show (website page and /api/app/customers). */
export async function loadCustomers() {
  const s = await db().collection("customers").limit(500).get();
  return s.docs
    .map(snap)
    .sort((a, b) => (b.lastRequestAt || 0) - (a.lastRequestAt || 0))
    .map((c) => ({
      id: c.id,
      name: c.name || "–",
      organisation: c.organisation || "",
      email: c.email || "–",
      phone: c.phone || "",
      city: c.city || "",
      lastRequest: c.lastRequestAt ? fmtDate(c.lastRequestAt) : "–",
    }));
}
